// backend/controllers/appointmentController.js
const db = require('../models');
const { Op, Sequelize } = require('sequelize');
const { format } = require('date-fns');
const moment = require('moment');
const { _internalCreateNotification } = require('./notificationController');
const crypto = require('crypto');
const { hashPassword } = require('../utils/passwordUtils');
const { tryCreatePublicPaymentToken } = require('../utils/publicPaymentToken');
const { _availability } = require('./availabilityController');
let sendWhatsAppText;
try {
  // Opcional: não rebentar o servidor se o serviço não estiver disponível no deploy
  ({ sendWhatsAppText } = require('../services/whatsappService'));
} catch (e) {
  sendWhatsAppText = async () => ({ ok: false, skipped: true });
}
let sendGuestAppointmentAccepted;
let sendGuestAppointmentRejected;
let sendGuestAppointmentTimeChanged;
let sendGuestAppointmentRescheduleProposed;
let sendAppointmentRequestPending;
let sendAppointmentCreatedByAdmin;
try {
  const emailService = require('../utils/emailService');
  sendGuestAppointmentAccepted = emailService.sendGuestAppointmentAccepted;
  sendGuestAppointmentRejected = emailService.sendGuestAppointmentRejected;
  sendGuestAppointmentTimeChanged = emailService.sendGuestAppointmentTimeChanged;
  sendGuestAppointmentRescheduleProposed = emailService.sendGuestAppointmentRescheduleProposed;
  sendAppointmentRequestPending = emailService.sendAppointmentRequestPending;
  sendAppointmentCreatedByAdmin = emailService.sendAppointmentCreatedByAdmin;
} catch (e) {
  sendGuestAppointmentAccepted = sendGuestAppointmentRejected = sendGuestAppointmentTimeChanged = sendGuestAppointmentRescheduleProposed = sendAppointmentRequestPending = sendAppointmentCreatedByAdmin = () => {};
}

// --- Gabinete partilhado: profissionais que usam o mesmo espaço físico (ex.: Elsa + Inês Soares) ---
// Em SHARED_OFFICE_STAFF_IDS listar IDs separados por vírgula (ex.: 2,5). Quando um tem consulta, o outro fica bloqueado.
const SHARED_OFFICE_STAFF_IDS = (process.env.SHARED_OFFICE_STAFF_IDS || '')
  .split(',')
  .map((id) => parseInt(id.trim(), 10))
  .filter((id) => !isNaN(id) && id > 0);

/**
 * Devolve os staffIds que partilham gabinete com o dado staffId (incluindo o próprio).
 * Se o staffId não estiver no grupo, devolve apenas [staffId].
 */
const getStaffIdsSharingOffice = (staffId) => {
  const sid = parseInt(staffId, 10);
  if (isNaN(sid)) return [staffId];
  if (SHARED_OFFICE_STAFF_IDS.length === 0) return [sid];
  if (SHARED_OFFICE_STAFF_IDS.includes(sid)) return [...SHARED_OFFICE_STAFF_IDS];
  return [sid];
};

const createOrGetExternalClientForGuest = async ({ guestName, guestEmail, guestPhone }) => {
  const raw = String(guestName || '').trim().replace(/\s+/g, ' ');
  if (!raw) throw new Error('guestName em falta');
  const trimmedEmail = guestEmail != null ? String(guestEmail).trim().toLowerCase() : '';
  const trimmedPhone = guestPhone != null ? String(guestPhone).trim() : '';
  if (!trimmedEmail && !trimmedPhone) throw new Error('guestEmail/guestPhone em falta');

  if (trimmedEmail) {
    const existingByEmail = await db.User.findOne({ where: { email: trimmedEmail } });
    if (existingByEmail) return existingByEmail;
  }

  const parts = raw.split(' ');
  const firstName = parts.slice(0, -1).join(' ') || parts[0] || 'Cliente';
  const lastName = parts.length > 1 ? parts[parts.length - 1] : 'Externo';

  const existingExternal = await db.User.findOne({
    where: {
      firstName,
      lastName,
      isExternalClient: true,
      ...(trimmedPhone ? { phone: trimmedPhone } : {}),
    },
  });
  if (existingExternal) return existingExternal;

  const token = crypto.randomBytes(10).toString('hex');
  const syntheticEmail = trimmedEmail || `external+${Date.now()}-${token}@example.invalid`;
  const randomPassword = crypto.randomBytes(24).toString('hex');
  const hashedPassword = await hashPassword(randomPassword);

  return db.User.create({
    firstName,
    lastName,
    email: syntheticEmail,
    phone: trimmedPhone || null,
    password: hashedPassword,
    approvedAt: new Date(),
    gdprConsent: true,
    isExternalClient: true,
  });
};

// --- Função Auxiliar para Verificar Conflitos de Consulta (inclui gabinete partilhado) ---
const checkForStaffAppointmentConflict = async (staffId, date, time, durationMinutes, excludeAppointmentId = null) => {
  const requestedStartTime = new Date(`${date}T${time}Z`);
  const requestedEndTime = new Date(requestedStartTime.getTime() + durationMinutes * 60000);

  // Regra de negócio: não pode haver 2 consultas ao mesmo tempo (mesmo com profissionais diferentes).
  // Pode ser desligado em casos excepcionais via env var.
  const blockAcrossAllStaff = process.env.BLOCK_APPOINTMENTS_ACROSS_STAFF !== 'false';
  const staffIdsToCheck = blockAcrossAllStaff ? null : getStaffIdsSharingOffice(staffId);

  const whereClauseForConflict = {
    date: date,
    status: { [Op.in]: ['agendada', 'confirmada', 'concluída', 'não_compareceu', 'pendente_aprovacao_staff'] },
    ...(excludeAppointmentId && { id: { [Op.ne]: excludeAppointmentId } })
  };
  if (staffIdsToCheck) {
    whereClauseForConflict.staffId = { [Op.in]: staffIdsToCheck };
  }

  const existingAppointments = await db.Appointment.findAll({ where: whereClauseForConflict });

  for (const existingAppt of existingAppointments) {
    const existingStartTime = new Date(`${existingAppt.date}T${existingAppt.time}Z`);
    const existingEndTime = new Date(existingStartTime.getTime() + existingAppt.durationMinutes * 60000);

    if (requestedStartTime < existingEndTime && requestedEndTime > existingStartTime) {
      return existingAppt;
    }
  }
  return null;
};

// --- Disponibilidade (blocos de 30min) + conflitos (consultas existentes) ---
const AVAIL_BLOCK_MINUTES = 30;

const getAvailabilityBlocksForStaffDate = async ({ staffId, date }) => {
  const rows = await db.StaffAvailabilitySlot.findAll({
    where: { staffId, date },
    attributes: ['time'],
  });
  if (!rows || rows.length === 0) {
    return new Set(_availability.buildDefaultBlocks());
  }
  return new Set(rows.map((r) => String(r.time).substring(0, 5)));
};

const computeAvailableSlotsForStaffDate = async ({ staffId, date, durationMinutes }) => {
  const slotDuration = parseInt(durationMinutes, 10);
  if (!date || !staffId || isNaN(slotDuration) || slotDuration <= 0) return [];

  const blocks = await getAvailabilityBlocksForStaffDate({ staffId, date });
  const dayBlocks = _availability.buildAllDayBlocks(); // 08:00..19:30 (blocos)

  const requiredBlocksCount = Math.max(1, Math.ceil(slotDuration / AVAIL_BLOCK_MINUTES));

  const potentialStarts = [];
  for (const start of dayBlocks) {
    const startMins = _availability.toMinutes(start);
    const endMins = startMins + requiredBlocksCount * AVAIL_BLOCK_MINUTES;
    if (endMins > _availability.toMinutes(_availability.DAY_END)) continue;

    let ok = true;
    for (let i = 0; i < requiredBlocksCount; i++) {
      const t = _availability.minutesToHHMM(startMins + i * AVAIL_BLOCK_MINUTES);
      if (!blocks.has(t)) {
        ok = false;
        break;
      }
    }
    if (ok) potentialStarts.push(start);
  }

  const blockAcrossAllStaff = process.env.BLOCK_APPOINTMENTS_ACROSS_STAFF !== 'false';
  const staffIdsInOffice = blockAcrossAllStaff ? null : getStaffIdsSharingOffice(staffId);
  const whereExistingAppointments = {
    date,
    status: { [Op.notIn]: ['disponível', 'cancelada_pelo_cliente', 'cancelada_pelo_staff', 'rejeitada_pelo_staff'] },
  };
  if (staffIdsInOffice) {
    whereExistingAppointments.staffId = { [Op.in]: staffIdsInOffice };
  }
  const existingAppointments = await db.Appointment.findAll({
    where: whereExistingAppointments,
    attributes: ['time', 'durationMinutes'],
  });

  return potentialStarts.filter((slot) => {
    const slotStart = moment.utc(`${date}T${slot}`);
    const slotEnd = slotStart.clone().add(slotDuration, 'minutes');
    return !existingAppointments.some((existing) => {
      const existingStart = moment.utc(`${date}T${existing.time}`);
      const existingEnd = existingStart.clone().add(existing.durationMinutes, 'minutes');
      return slotStart.isBefore(existingEnd) && slotEnd.isAfter(existingStart);
    });
  });
};

// --- Função Auxiliar Interna para Criar Pagamento de Sinal ---
const internalCreateSignalPayment = async (appointmentInstance, staffIdRequesting = null) => {
  if (!appointmentInstance || !appointmentInstance.id || !appointmentInstance.userId || !appointmentInstance.totalCost) {
    console.warn(`Consulta ID ${appointmentInstance?.id}: dados insuficientes para criar pagamento de sinal (userId: ${appointmentInstance?.userId}, totalCost: ${appointmentInstance?.totalCost}).`);
    return null;
  }
  const signalAmount = parseFloat((appointmentInstance.totalCost * 0.25).toFixed(2));
  if (signalAmount <= 0.00) {
    console.log(`Sinal para consulta ${appointmentInstance.id} é zero ou negativo (${signalAmount}), não será criado pagamento.`);
    return null;
  }

  try {
    const existingSignalPayment = await db.Payment.findOne({
      where: {
        relatedResourceId: appointmentInstance.id,
        relatedResourceType: 'appointment',
        category: 'sinal_consulta',
      }
    });

    if (existingSignalPayment && existingSignalPayment.status === 'pendente') {
      console.log(`Pagamento de sinal pendente já existe para consulta.`);
      return existingSignalPayment;
    }
    if (existingSignalPayment && existingSignalPayment.status === 'pago') {
        console.log(`Pagamento de sinal já está pago para consulta.`);
        if (!appointmentInstance.signalPaid || appointmentInstance.status === 'agendada') {
            appointmentInstance.signalPaid = true;
            appointmentInstance.status = 'confirmada';
            await appointmentInstance.save();
        }
        return existingSignalPayment;
    }

    const today = new Date();
    const appointmentDate = new Date(appointmentInstance.date); 
    const referenceMonth = format(appointmentDate, 'yyyy-MM');

    let professionalForDesc = appointmentInstance.professional;
    if (!professionalForDesc && appointmentInstance.staffId) {
        professionalForDesc = await db.Staff.findByPk(appointmentInstance.staffId);
    }

    const signalPayment = await db.Payment.create({
      userId: appointmentInstance.userId,
      amount: signalAmount,
      paymentDate: format(today, 'yyyy-MM-dd'),
      referenceMonth: referenceMonth,
      category: 'sinal_consulta',
      description: `Sinal (25%) para consulta com ${professionalForDesc?.firstName || 'N/A'} em ${format(appointmentDate, 'dd/MM/yyyy')}`,
      status: 'pendente',
      staffId: staffIdRequesting || appointmentInstance.staffId,
      relatedResourceId: appointmentInstance.id,
      relatedResourceType: 'appointment',
    });
    console.log(`Pagamento de sinal criado para consulta.`);

    // WhatsApp: mesmo aviso do email (sinal + link). Idempotente via pendingWhatsAppSentAt.
    try {
      const freshPayment = await db.Payment.findByPk(signalPayment.id);
      if (freshPayment && !freshPayment.pendingWhatsAppSentAt) {
        const client = await db.User.findByPk(appointmentInstance.userId, {
          attributes: ['id', 'firstName', 'phone', 'email', 'isExternalClient'],
        });
        const phone = client?.phone || appointmentInstance.guestPhone;
        if (phone) {
          const {
            buildPaymentUrl,
            buildSignalPaymentWhatsAppBody,
          } = require('../utils/paymentWhatsApp');
          const professional = appointmentInstance.professional
            || (appointmentInstance.staffId
              ? await db.Staff.findByPk(appointmentInstance.staffId, { attributes: ['firstName', 'lastName'] })
              : null);
          const guestEmail = appointmentInstance.guestEmail || (client?.isExternalClient ? client.email : null);
          const paymentUrl = buildPaymentUrl(freshPayment, {
            guestEmail,
            preferPublic: !!appointmentInstance.guestEmail || !!client?.isExternalClient,
          });
          const body = buildSignalPaymentWhatsAppBody({
            clientName: appointmentInstance.guestName || client?.firstName,
            appointmentDate: appointmentInstance.date,
            appointmentTime: appointmentInstance.time,
            signalAmount: freshPayment.amount,
            paymentUrl,
            professionalName: professional
              ? `${professional.firstName || ''} ${professional.lastName || ''}`.trim()
              : null,
          });
          const sent = await sendWhatsAppText({ to: phone, body });
          if (sent.ok) {
            freshPayment.pendingWhatsAppSentAt = new Date();
            await freshPayment.save();
          }
        }
      }
    } catch (e) {
      console.error('Falha ao enviar WhatsApp de pagamento pendente:', e);
    }

    return signalPayment;
  } catch (error) {
    console.error(`Erro ao criar pagamento de sinal para consulta ${appointmentInstance.id}:`, error);
    return null;
  }
};


// --- Funções do Controlador ---
const adminCreateAppointment = async (req, res) => {
  const { date, time, staffId, userId, status, durationMinutes, totalCost, guestName, guestEmail, guestPhone } = req.body;

  if (!date || !time || !staffId || durationMinutes === undefined) {
    return res.status(400).json({ message: 'Data, hora, ID do profissional e duração são obrigatórios.' });
  }
  const parsedDuration = parseInt(durationMinutes);
  if (isNaN(parsedDuration) || parsedDuration <= 0) {
    return res.status(400).json({ message: 'Duração deve ser um número positivo.' });
  }
  // Se a consulta for criada por staff com cliente/visitante, o custo total é obrigatório (vai gerar sinal 25%).
  if (userId && (totalCost === undefined || parseFloat(totalCost) <= 0)) {
    return res.status(400).json({ message: 'Custo total da consulta (positivo) é obrigatório ao atribuir um cliente.' });
  }
  const isGuestBooking = !userId && (guestName != null || guestEmail != null || guestPhone != null);
  if (isGuestBooking && (!guestName || (!guestEmail && !guestPhone))) {
    return res.status(400).json({ message: 'Para marcar para visitante (sem conta), nome e pelo menos um contacto (email ou telemóvel) são obrigatórios.' });
  }
  if (isGuestBooking && (totalCost === undefined || parseFloat(totalCost) <= 0)) {
    return res.status(400).json({ message: 'Custo total da consulta (positivo) é obrigatório ao criar para visitante.' });
  }

  try {
    const professional = await db.Staff.findByPk(parseInt(staffId));
    if (!professional) { return res.status(404).json({ message: 'Profissional (staff) não encontrado.' }); }
    if (!['physiotherapist', 'trainer', 'admin', 'osteopata', 'employee'].includes(professional.role)) { return res.status(400).json({ message: 'O ID do profissional fornecido não tem permissão para consultas.' }); }

    let clientUser = null;
    let resolvedUserId = userId ? parseInt(userId) : null;
    if (userId) {
      clientUser = await db.User.findByPk(parseInt(userId));
      if (!clientUser) { return res.status(404).json({ message: 'Cliente (user) não encontrado.' }); }
    } else if (isGuestBooking) {
      clientUser = await createOrGetExternalClientForGuest({ guestName, guestEmail, guestPhone });
      resolvedUserId = clientUser.id;
    }

    const conflict = await checkForStaffAppointmentConflict(parseInt(staffId), date, time, parsedDuration);
    if (conflict) {
      return res.status(409).json({ message: `Conflito de horário para o profissional. Já existe uma consulta (${conflict.status}) nesse período.` });
    }

    const newAppointment = await db.Appointment.create({
      date,
      time,
      staffId: parseInt(staffId),
      userId: resolvedUserId,
      // Regra: se tem cliente/visitante (logo, é assumida pelo staff), fica sempre AGENDADA.
      // Só fica "disponível" se for horário vago (sem user).
      status: resolvedUserId ? 'agendada' : (status || 'disponível'),
      durationMinutes: parsedDuration,
      totalCost: (userId || isGuestBooking) && totalCost ? parseFloat(totalCost) : null,
      signalPaid: false,
      ...(isGuestBooking && {
        guestName: String(guestName).trim(),
        guestEmail: guestEmail ? String(guestEmail).trim().toLowerCase() : null,
        guestPhone: guestPhone ? String(guestPhone).trim() : null,
      }),
    });

    newAppointment.professional = professional; 

    let signalPaymentCreated = null;
    if (newAppointment.userId && newAppointment.status === 'agendada' && newAppointment.totalCost && newAppointment.totalCost > 0) {
      signalPaymentCreated = await internalCreateSignalPayment(newAppointment, req.staff.id);
    }

    const createdApptWithDetails = await db.Appointment.findByPk(newAppointment.id, {
        include: [{model: db.User, as: 'client'}, {model: db.Staff, as: 'professional'}]
    });


    if (newAppointment.staffId) {
      _internalCreateNotification({
        recipientStaffId: newAppointment.staffId,
        message: `Um novo horário/consulta foi adicionado à sua agenda para ${format(new Date(newAppointment.date), 'dd/MM/yyyy')} às ${newAppointment.time.substring(0,5)}.`,
        type: 'APPOINTMENT_SCHEDULED_STAFF',
        relatedResourceId: newAppointment.id,
        relatedResourceType: 'appointment',
        link: `/admin/calendario-geral` 
      });
    }
    // Notificar o cliente se uma consulta foi criada e atribuída a ele
    if (newAppointment.userId && clientUser) {
      _internalCreateNotification({
        recipientUserId: newAppointment.userId,
        message: `Uma consulta com ${professional.firstName} foi agendada para si em ${format(new Date(newAppointment.date), 'dd/MM/yyyy')} às ${newAppointment.time.substring(0,5)}.`,
        type: 'APPOINTMENT_SCHEDULED_CLIENT',
        relatedResourceId: newAppointment.id,
        relatedResourceType: 'appointment',
        link: `/calendario`
      });
      const to = clientUser.email;
      const clientName = `${(clientUser.firstName || '').trim()} ${(clientUser.lastName || '').trim()}`.trim() || 'Cliente';
      const professionalName = `${(professional.firstName || '').trim()} ${(professional.lastName || '').trim()}`.trim() || 'Profissional';
      const timeStr = String(newAppointment.time).substring(0, 5);
      const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
      const totalCostValue = newAppointment.totalCost != null ? parseFloat(newAppointment.totalCost) : null;
      const signalAmount = totalCostValue != null ? parseFloat((totalCostValue * 0.25).toFixed(2)) : null;
      let paymentUrl;
      if (signalPaymentCreated) {
        if (newAppointment.guestEmail || newAppointment.guestPhone) {
          const token = tryCreatePublicPaymentToken({ paymentId: signalPaymentCreated.id, email: to });
          paymentUrl = token ? `${frontendUrl}/pagar?token=${token}` : undefined;
        } else {
          paymentUrl = `${frontendUrl}/meus-pagamentos?pay=${signalPaymentCreated.id}`;
        }
      }

      sendAppointmentCreatedByAdmin({
        to,
        clientName,
        professionalName,
        date: newAppointment.date,
        time: timeStr,
        totalCost: totalCostValue || undefined,
        signalAmount: signalAmount || undefined,
        paymentUrl: paymentUrl || undefined,
      }).catch(err => console.error('Email consulta criada por staff/admin:', err));
    }

    res.status(201).json(createdApptWithDetails);
  } catch (error) {
    console.error('Erro (admin) ao criar consulta:', error);
    if (error.name === 'SequelizeValidationError') { return res.status(400).json({ message: 'Erro de validação', errors: error.errors.map(e => e.message) }); }
    res.status(500).json({ message: 'Erro interno do servidor ao criar a consulta.', error: error.message });
  }
};


const getAllAppointments = async (req, res) => {
  const { staffId: queryStaffId, dateFrom, dateTo, status: queryStatus, userId: queryUserIdFromAdmin } = req.query;
  let whereClause = {};

  if (req.user && !req.staff) { 
    const clientId = req.user.id;
    whereClause = {
      [Op.or]: [
        { userId: clientId },
        { status: 'disponível', userId: null }, 
      ]
    };
    if (queryStaffId) {
      const clientSpecificClause = whereClause[Op.or].filter(cond => cond.userId === clientId);
      const availableForStaffClause = { status: 'disponível', userId: null, staffId: queryStaffId };
      whereClause = {
        [Op.or]: [
          ...clientSpecificClause.map(cond => ({...cond, staffId: queryStaffId})),
          availableForStaffClause
        ]
      };
    }
    if (queryStatus) {
        const clientSpecificStatuses = whereClause[Op.or].filter(cond => cond.userId === clientId).map(cond => ({ ...cond, status: queryStatus }));
        const availableWithStatus = { status: 'disponível', userId: null }; 
        if(queryStaffId) availableWithStatus.staffId = queryStaffId;

        whereClause = { [Op.or]: [...clientSpecificStatuses, availableWithStatus ] };
    }
  } else if (req.staff) { 
    if (req.staff.role === 'admin') {
        if (queryUserIdFromAdmin) whereClause.userId = queryUserIdFromAdmin;
        if (queryStaffId) whereClause.staffId = queryStaffId;
        if (queryStatus) whereClause.status = queryStatus;
    } else { 
        whereClause = {
            [Op.or]: [
                { staffId: req.staff.id },
                { status: 'disponível', userId: null }, 
                
            ]
        };
        if (queryUserIdFromAdmin) { 
             whereClause = { [Op.and]: [ whereClause, { userId: queryUserIdFromAdmin } ]};
        }
        if (queryStatus) { 
             whereClause = { [Op.and]: [ whereClause, { status: queryStatus } ]};
        }
    }
  } else {
    return res.status(403).json({ message: "Acesso não autorizado - utilizador não identificado." });
  }

  if (dateFrom && dateTo) whereClause.date = { [Op.between]: [dateFrom, dateTo] };
  else if (dateFrom) whereClause.date = { [Op.gte]: dateFrom };
  else if (dateTo) whereClause.date = { [Op.lte]: dateTo };

  try {
    const appointments = await db.Appointment.findAll({
      where: whereClause,
      include: [
        { model: db.User, as: 'client', attributes: ['id', 'firstName', 'lastName', 'email'] },
        { model: db.Staff, as: 'professional', attributes: ['id', 'firstName', 'lastName', 'email', 'role'] },
      ],
      order: [['date', 'ASC'], ['time', 'ASC']],
    });
    res.status(200).json(appointments);
  } catch (error) {
    console.error('Erro ao listar consultas:', error);
    res.status(500).json({ message: 'Erro interno do servidor ao listar as consultas.', error: error.message });
  }
};


const getAppointmentById = async (req, res) => {
  const { id } = req.params;
  try {
    const appointment = await db.Appointment.findByPk(id, {
      include: [
        { model: db.User, as: 'client', attributes: ['id', 'firstName', 'lastName', 'email'] },
        { model: db.Staff, as: 'professional', attributes: ['id', 'firstName', 'lastName', 'email', 'role'] }
      ],
    });
    if (!appointment) {
      return res.status(404).json({ message: 'Consulta não encontrada.' });
    }

    let canView = false;
    if (req.staff) { 
        if (req.staff.role === 'admin' || appointment.staffId === req.staff.id) {
            canView = true;
        }
    } else if (req.user) {
        if (appointment.userId === req.user.id || appointment.status === 'disponível') {
            canView = true;
        }
    }

    if (!canView) {
        return res.status(403).json({ message: 'Não tem permissão para ver esta consulta.' });
    }

    res.status(200).json(appointment);
  } catch (error) {
    console.error('Erro ao obter consulta por ID:', error);
    res.status(500).json({ message: 'Erro interno do servidor.', error: error.message });
  }
};


const adminUpdateAppointment = async (req, res) => {
    const { id } = req.params;
    const {
      date,
      time,
      staffId,
      userId,
      notes,
      status,
      durationMinutes,
      totalCost,
      guestName,
      guestEmail,
      guestPhone,
    } = req.body;
    try {
        const appointment = await db.Appointment.findByPk(id, {
            include: [{ model: db.Staff, as: 'professional' }]
        });
        if (!appointment) { return res.status(404).json({ message: 'Consulta não encontrada.' }); }

        const originalUserId = appointment.userId;
        const originalStatus = appointment.status;
        const originalDate = appointment.date;
        const originalTime = appointment.time;
        const originalStaffId = appointment.staffId;
        const originalDurationMinutes = appointment.durationMinutes;

        if (date) appointment.date = date;
        if (time) appointment.time = time;
        if (durationMinutes !== undefined) appointment.durationMinutes = parseInt(durationMinutes, 10);
        if (notes !== undefined) appointment.notes = notes;
        if (status) {
            const statusAttr = db.Appointment.rawAttributes?.status;
            const allowedStatuses = statusAttr?.values || [];
            if (!allowedStatuses.length || !allowedStatuses.includes(status)) {
                return res.status(400).json({ message: 'Status inválido.' });
            }
            appointment.status = status;
        }

        if (staffId) {
            const professional = await db.Staff.findByPk(parseInt(staffId, 10));
            if (!professional) return res.status(404).json({ message: 'Profissional não encontrado.' });
            appointment.staffId = parseInt(staffId, 10);
            appointment.professional = professional;
        }

        const wantsExistingClient = userId !== undefined && userId !== null && userId !== '';
        const parsedUserId = wantsExistingClient ? parseInt(userId, 10) : NaN;
        const hasValidUserId = wantsExistingClient && !Number.isNaN(parsedUserId);

        const gn = guestName != null ? String(guestName).trim() : '';
        const ge = guestEmail != null ? String(guestEmail).trim().toLowerCase() : '';
        const gp = guestPhone != null ? String(guestPhone).trim() : '';
        /** Visitante: nome (≥2) + contacto no corpo; prioridade sobre userId vazio/null. */
        const wantsGuestFromBody = !!(gn.length >= 2 && (ge || gp));

        if (hasValidUserId) {
            const clientUser = await db.User.findByPk(parsedUserId);
            if (!clientUser) return res.status(404).json({ message: 'Cliente não encontrado.' });
            appointment.userId = parsedUserId;
            appointment.guestName = null;
            appointment.guestEmail = null;
            appointment.guestPhone = null;
            if (appointment.status === 'disponível') appointment.status = 'agendada';
            if (totalCost !== undefined && parseFloat(totalCost) > 0) {
                appointment.totalCost = parseFloat(totalCost);
            } else if (
                (parsedUserId !== originalUserId || appointment.totalCost === null || appointment.totalCost <= 0)
            ) {
                return res.status(400).json({ message: 'Custo total (positivo) é obrigatório ao atribuir ou alterar o cliente na consulta.' });
            }
        } else if (wantsGuestFromBody) {
            if (totalCost === undefined || parseFloat(totalCost) <= 0) {
                return res.status(400).json({ message: 'Custo total da consulta (positivo) é obrigatório ao atribuir visitante.' });
            }
            const clientUser = await createOrGetExternalClientForGuest({
                guestName: gn,
                guestEmail: ge || null,
                guestPhone: gp || null,
            });
            appointment.userId = clientUser.id;
            appointment.guestName = gn;
            appointment.guestEmail = ge || null;
            appointment.guestPhone = gp || null;
            appointment.totalCost = parseFloat(totalCost);
            appointment.signalPaid = false;
            if (appointment.status === 'disponível') appointment.status = 'agendada';
        } else {
            appointment.userId = null;
            appointment.guestName = null;
            appointment.guestEmail = null;
            appointment.guestPhone = null;
            appointment.totalCost = null;
            appointment.signalPaid = false;
            if (['agendada', 'confirmada'].includes(appointment.status)) {
                appointment.status = 'disponível';
            }
        }

        const normTime = (t) => String(t || '').substring(0, 5);
        const scheduleUnchanged =
            String(appointment.date) === String(originalDate) &&
            normTime(appointment.time) === normTime(originalTime) &&
            Number(appointment.staffId) === Number(originalStaffId) &&
            Number(appointment.durationMinutes) === Number(originalDurationMinutes);

        if (!scheduleUnchanged) {
            const timeForConflict = normTime(appointment.time);
            const conflict = await checkForStaffAppointmentConflict(
                appointment.staffId,
                appointment.date,
                timeForConflict,
                appointment.durationMinutes,
                appointment.id
            );
            if (conflict) {
                return res.status(409).json({ message: `Conflito de horário. Já existe uma consulta (${conflict.status}) nesse período.` });
            }
        }

        await appointment.save();

        const userChanged = (originalUserId || null) !== (appointment.userId || null);
        const needsSignalCreation =
            appointment.userId &&
            appointment.totalCost > 0 &&
            !appointment.signalPaid &&
            appointment.status === 'agendada' &&
            (userChanged || originalStatus === 'disponível');

        let signalPaymentCreated = null;
        if (needsSignalCreation) {
            if (!appointment.professional || appointment.professional.id !== appointment.staffId) {
                appointment.professional = await db.Staff.findByPk(appointment.staffId);
            }
            signalPaymentCreated = await internalCreateSignalPayment(appointment, req.staff.id);
        }

        const updatedAppointment = await db.Appointment.findByPk(id, { include: [{ model: db.User, as: 'client' }, { model: db.Staff, as: 'professional' }] });

        if (!originalUserId && appointment.userId && appointment.status === 'agendada' && sendAppointmentCreatedByAdmin) {
            const clientPlain = updatedAppointment?.client?.get ? updatedAppointment.client.get({ plain: true }) : updatedAppointment?.client;
            const prof = appointment.professional || updatedAppointment?.professional;
            const to = clientPlain?.email || appointment.guestEmail;
            if (to) {
                const clientName = clientPlain
                    ? `${(clientPlain.firstName || '').trim()} ${(clientPlain.lastName || '').trim()}`.trim() || 'Cliente'
                    : (appointment.guestName || 'Cliente');
                const professionalName = prof
                    ? `${(prof.firstName || '').trim()} ${(prof.lastName || '').trim()}`.trim()
                    : 'Profissional';
                const timeStr = String(appointment.time).substring(0, 5);
                const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
                const totalCostValue = appointment.totalCost != null ? parseFloat(appointment.totalCost) : null;
                const signalAmount = totalCostValue != null ? parseFloat((totalCostValue * 0.25).toFixed(2)) : null;
                let paymentUrl;
                if (signalPaymentCreated) {
                    if (appointment.guestEmail || appointment.guestPhone) {
                        const token = tryCreatePublicPaymentToken({ paymentId: signalPaymentCreated.id, email: to });
                        paymentUrl = token ? `${frontendUrl}/pagar?token=${token}` : undefined;
                    } else {
                        paymentUrl = `${frontendUrl}/meus-pagamentos?pay=${signalPaymentCreated.id}`;
                    }
                }
                setImmediate(() => {
                    sendAppointmentCreatedByAdmin({
                        to,
                        clientName,
                        professionalName,
                        date: appointment.date,
                        time: timeStr,
                        totalCost: totalCostValue || undefined,
                        signalAmount: signalAmount || undefined,
                        paymentUrl: paymentUrl || undefined,
                    }).catch((err) => console.error('Email consulta atualizada (novo cliente):', err));
                });
            }
        }

        if (appointment.guestEmail && sendGuestAppointmentTimeChanged &&
            (appointment.date !== originalDate || String(appointment.time).substring(0, 5) !== String(originalTime).substring(0, 5))) {
          const professionalName = appointment.professional ? `${appointment.professional.firstName} ${appointment.professional.lastName}` : 'o profissional';
          setImmediate(() => {
            sendGuestAppointmentTimeChanged({
              to: appointment.guestEmail,
              guestName: appointment.guestName || 'Visitante',
              professionalName,
              newDate: appointment.date,
              newTime: String(appointment.time).substring(0, 5),
            }).catch(err => console.error('Erro ao enviar email de alteração de horário ao visitante:', err));
          });
        }

        res.status(200).json(updatedAppointment);
    } catch (error) {
        console.error('Erro (admin) ao atualizar consulta:', error);
        if (error.name === 'SequelizeValidationError') { return res.status(400).json({ message: 'Erro de validação.', errors: error.errors.map(e => e.message) });}
        res.status(500).json({ message: 'Erro interno do servidor ao atualizar consulta.', error: error.message });
    }
};


const adminDeleteAppointment = async (req, res) => {
  const { id } = req.params;
  try {
    const appointment = await db.Appointment.findByPk(id);
    if (!appointment) {
      return res.status(404).json({ message: 'Consulta não encontrada.' });
    }
    await appointment.destroy();
    res.status(200).json({ message: 'Consulta eliminada com sucesso.' });
  } catch (error) {
    console.error('Erro (admin) ao eliminar consulta:', error);
    res.status(500).json({ message: 'Erro interno do servidor ao eliminar consulta.', error: error.message });
  }
};


const clientBookAppointment = async (req, res) => {
  const { appointmentId } = req.params;
  const userId = req.user.id; 

  try {
    const appointment = await db.Appointment.findByPk(appointmentId, {
        include: [{model: db.Staff, as: 'professional'}] 
    });
    if (!appointment) { return res.status(404).json({ message: 'Horário de consulta não encontrado.' });}
    if (appointment.userId !== null) { return res.status(400).json({ message: 'Este horário já está ocupado.' });}
    if (appointment.status !== 'disponível') { return res.status(400).json({ message: 'Este horário não está disponível para marcação.' });}
    
    // Verificar se o cliente já tem outra consulta (não cancelada/rejeitada) no mesmo horário
    const clientOwnConflict = await checkForStaffAppointmentConflict(appointment.staffId, appointment.date, appointment.time, appointment.durationMinutes, null, userId);
    if(clientOwnConflict) { return res.status(409).json({ message: 'Já tens outra consulta marcada para esta data e hora com este profissional, ou o profissional está ocupado.' });}
    
    appointment.userId = userId;
    appointment.status = 'agendada'; 

    
    if (!appointment.totalCost || appointment.totalCost <= 0) {
      console.warn(`Consulta ID ${appointment.id} marcada por cliente não tem totalCost definido. Sinal não será gerado.`);
    }
    
    await appointment.save();

    if (appointment.userId && appointment.status === 'agendada' && appointment.totalCost && appointment.totalCost > 0) {
      await internalCreateSignalPayment(appointment, null); 
    }

    const bookedAppointment = await db.Appointment.findByPk(appointmentId, { include: [{ model: db.User, as: 'client' }, { model: db.Staff, as: 'professional' }]});

    // Notificar o cliente
    _internalCreateNotification({
      recipientUserId: userId,
      message: `Consulta marcada com ${appointment.professional?.firstName} para ${format(new Date(appointment.date), 'dd/MM/yyyy')} às ${appointment.time.substring(0,5)}. Aguarda pagamento do sinal para confirmação.`,
      type: 'APPOINTMENT_BOOKED_CLIENT',
      relatedResourceId: appointment.id,
      relatedResourceType: 'appointment',
      link: `/meus-pagamentos` 
    });

    // Notificar o profissional
    if (appointment.staffId) {
      const client = await db.User.findByPk(userId); 
      _internalCreateNotification({
        recipientStaffId: appointment.staffId,
        message: `Nova consulta marcada por ${client?.firstName} ${client?.lastName} para ${format(new Date(appointment.date), 'dd/MM/yyyy')} às ${appointment.time.substring(0,5)}.`,
        type: 'APPOINTMENT_BOOKED_STAFF',
        relatedResourceId: appointment.id,
        relatedResourceType: 'appointment',
        link: `/admin/calendario-geral`
      });
    }

    res.status(200).json({ message: 'Consulta marcada! Pagamento do sinal pendente.', appointment: bookedAppointment });
  } catch (error) {
    console.error('Erro (cliente) ao marcar consulta:', error);
    res.status(500).json({ message: 'Erro interno do servidor ao marcar consulta.', error: error.message });
  }
};


const clientCancelAppointmentBooking = async (req, res) => {
  const { appointmentId } = req.params;
  const userId = req.user.id;
  try {
    const appointment = await db.Appointment.findByPk(appointmentId, { include: [{ model: db.Staff, as: 'professional' }]});
    if (!appointment) { return res.status(404).json({ message: 'Consulta não encontrada.' });}
    if (appointment.userId !== userId) { return res.status(403).json({ message: 'Não tem permissão para cancelar esta consulta.' });}
    
    // Bloqueia cancelamentos para consultas já iniciadas/terminadas
    try {
      const start = new Date(`${appointment.date}T${appointment.time}`);
      if (!isNaN(start) && start <= new Date()) {
        return res.status(400).json({ message: 'Não é possível cancelar uma consulta já iniciada ou passada.' });
      }
    } catch (e) { /* ignorar parse errors */ }

    if (!['agendada', 'confirmada'].includes(appointment.status)) {
        return res.status(400).json({ message: `Não é possível cancelar uma consulta com status '${appointment.status}'. Contacte o suporte.`});
    }

    // Ao cancelar, o horário volta a estar disponível
    appointment.userId = null;
    appointment.status = 'disponível';
    appointment.signalPaid = false; 
    const signalPayment = await db.Payment.findOne({
        where: {
            relatedResourceId: appointment.id,
            relatedResourceType: 'appointment',
            category: 'sinal_consulta',
            userId: userId
        }
    });
    if (signalPayment && signalPayment.status === 'pendente') {
        signalPayment.status = 'cancelado'; 
        signalPayment.description = (signalPayment.description || '') + ` (Consulta ${appointment.id} cancelada pelo cliente)`;
        await signalPayment.save();
    } else if (signalPayment && signalPayment.status === 'pago') {
        appointment.status = 'cancelada_pelo_cliente'; 
    }

    await appointment.save();

    const updatedAppointment = await db.Appointment.findByPk(appointmentId, { include: [{ model: db.User, as: 'client' }, { model: db.Staff, as: 'professional' }]});

    // Notificar o cliente
    _internalCreateNotification({
      recipientUserId: userId,
      message: `A sua consulta de ${format(new Date(appointment.date), 'dd/MM/yyyy')} com ${appointment.professional?.firstName} foi cancelada.`,
      type: 'APPOINTMENT_CANCELLED_CLIENT',
      relatedResourceId: appointment.id,
      relatedResourceType: 'appointment',
      link: `/calendario`
    });

    // Notificar o profissional
    if (appointment.staffId) {
      const client = await db.User.findByPk(userId);
      _internalCreateNotification({
        recipientStaffId: appointment.staffId,
        message: `Consulta cancelada por ${client?.firstName} ${client?.lastName} para ${format(new Date(appointment.date), 'dd/MM/yyyy')} às ${appointment.time.substring(0,5)}. O horário está novamente disponível.`,
        type: 'APPOINTMENT_CANCELLED_STAFF',
        relatedResourceId: appointment.id,
        relatedResourceType: 'appointment',
        link: `/admin/calendario-geral`
      });
    }

    res.status(200).json({ message: 'Consulta cancelada com sucesso.', appointment: updatedAppointment });
  } catch (error) {
    console.error('Erro (cliente) ao cancelar consulta:', error);
    res.status(500).json({ message: 'Erro interno do servidor ao cancelar consulta.', error: error.message });
  }
};


const clientRequestAppointment = async (req, res) => {
  const { staffId, date, time, notes, durationMinutes = 60 } = req.body; 
  const userId = req.user.id;

  if (!staffId || !date || !time) {
    return res.status(400).json({ message: 'Campos obrigatórios em falta: ID do profissional, data e hora.' });
  }
  if (isNaN(parseInt(staffId))) {
    return res.status(400).json({ message: 'ID do profissional deve ser um número.' });
  }
  const parsedDuration = parseInt(durationMinutes);
  if (isNaN(parsedDuration) || parsedDuration <= 0) {
      return res.status(400).json({message: "Duração inválida."});
  }


  try {
    const professional = await db.Staff.findByPk(parseInt(staffId));
    if (!professional || !['physiotherapist', 'trainer', 'admin'].includes(professional.role)) {
      return res.status(404).json({ message: 'Profissional não encontrado ou não habilitado para consultas.' });
    }

    const conflict = await checkForStaffAppointmentConflict(parseInt(staffId), date, time, parsedDuration);
    if (conflict) {
      return res.status(409).json({ message: `O profissional selecionado já tem uma consulta (${conflict.status}) nesse período. Por favor, escolha outro horário.` });
    }
    
    const clientOwnConflict = await db.Appointment.findOne({
        where: {
            userId, date, time, 
            status: { [Op.notIn]: ['cancelada_pelo_cliente', 'cancelada_pelo_staff', 'rejeitada_pelo_staff', 'disponível']}
        }
    });
    if (clientOwnConflict) {
        return res.status(409).json({ message: 'Já tens outra consulta agendada para este horário.' });
    }

    const newAppointmentRequest = await db.Appointment.create({
      userId,
      staffId: parseInt(staffId),
      date,
      time,
      durationMinutes: parsedDuration,
      notes,
      status: 'pendente_aprovacao_staff',
    
    });

    // Notificar o profissional do pedido
    const client = await db.User.findByPk(userId, { attributes: ['id', 'firstName', 'lastName', 'email'] });
    if (newAppointmentRequest.staffId) {
      _internalCreateNotification({
        recipientStaffId: newAppointmentRequest.staffId,
        message: `Novo pedido de consulta de ${client?.firstName} ${client?.lastName} para ${format(new Date(newAppointmentRequest.date), 'dd/MM/yyyy')} às ${newAppointmentRequest.time.substring(0,5)}.`,
        type: 'APPOINTMENT_REQUESTED_STAFF',
        relatedResourceId: newAppointmentRequest.id,
        relatedResourceType: 'appointment',
        link: `/admin/appointment-requests`
      });
    }

    // Email ao cliente: pedido pendente de confirmação (design incorporado)
    if (client?.email && sendAppointmentRequestPending) {
      const professional = await db.Staff.findByPk(newAppointmentRequest.staffId, { attributes: ['firstName', 'lastName'] });
      const professionalName = professional ? `${professional.firstName} ${professional.lastName}` : 'o profissional';
      setImmediate(() => {
        sendAppointmentRequestPending({
          to: client.email,
          clientName: `${client.firstName || ''} ${client.lastName || ''}`.trim() || 'Cliente',
          professionalName,
          date: newAppointmentRequest.date,
          time: String(newAppointmentRequest.time).substring(0, 5),
        }).catch(err => console.error('Erro ao enviar email de pedido pendente ao cliente:', err));
      });
    }

    res.status(201).json({
        message: 'Pedido de consulta enviado com sucesso! Aguarda a aprovação do profissional.',
        appointment: newAppointmentRequest
    });

  } catch (error) {
    console.error('Erro (cliente) ao solicitar consulta:', error);
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ message: 'Erro de validação', errors: error.errors.map(e => e.message) });
    }
    res.status(500).json({ message: 'Erro interno do servidor ao solicitar consulta.', error: error.message });
  }
};


const staffRespondToAppointmentRequest = async (req, res) => {
  const { appointmentId } = req.params;
  const { decision, totalCost } = req.body; 
  const staffMemberId = req.staff.id;

  if (!decision || !['accept', 'reject'].includes(decision)) {
    return res.status(400).json({ message: "Decisão inválida. Deve ser 'accept' ou 'reject'." });
  }
  if (decision === 'accept' && (totalCost === undefined || parseFloat(totalCost) <= 0)) {
    return res.status(400).json({ message: "Custo total da consulta (positivo) é obrigatório ao aceitar o pedido." });
  }

  try {
    const appointment = await db.Appointment.findByPk(appointmentId, {
        include: [{ model: db.Staff, as: 'professional' }, { model: db.User, as: 'client' }]
    });

    if (!appointment) { return res.status(404).json({ message: 'Pedido de consulta não encontrado.' }); }
    if (appointment.staffId !== staffMemberId && req.staff.role !== 'admin') { return res.status(403).json({ message: 'Não tem permissão para responder a este pedido.' }); }
    if (appointment.status !== 'pendente_aprovacao_staff') { return res.status(400).json({ message: `Este pedido já foi processado (status atual: ${appointment.status}).` }); }

    let signalPaymentCreated = null;
    if (decision === 'accept') {
      const conflict = await checkForStaffAppointmentConflict(
        appointment.staffId,
        appointment.date,
        appointment.time,
        appointment.durationMinutes,
        appointment.id
      );
      if (conflict) {
        return res.status(409).json({
          message: 'Conflito de horário detetado com outra consulta. Não é possível aprovar este pedido no momento.',
          conflictingAppointmentId: conflict.id
        });
      }
      appointment.status = 'agendada';
      appointment.totalCost = parseFloat(totalCost);
      appointment.signalPaid = false;
      await appointment.save();

      // Se for visitante (sem conta), criar/associar um "cliente externo" para permitir pagamentos
      if (!appointment.userId && (appointment.guestName || appointment.guestEmail || appointment.guestPhone)) {
        const externalClient = await createOrGetExternalClientForGuest({
          guestName: appointment.guestName,
          guestEmail: appointment.guestEmail,
          guestPhone: appointment.guestPhone,
        });
        appointment.userId = externalClient.id;
        await appointment.save();
      }

      // Criar pagamento de sinal (guardar referência para o link do email / botão Stripe)
      if (appointment.userId && appointment.totalCost > 0) {
        signalPaymentCreated = await internalCreateSignalPayment(appointment, staffMemberId);
      }

    } else { // decision === 'reject'
      appointment.status = 'rejeitada_pelo_staff';
      await appointment.save();
    }

    const updatedAppointmentWithDetails = await db.Appointment.findByPk(appointmentId, {
      include: [{ model: db.User, as: 'client' }, { model: db.Staff, as: 'professional' }]
    });

    // Notificar o cliente da decisão (utilizador com conta)
    const payQuery = signalPaymentCreated ? `?pay=${signalPaymentCreated.id}` : '';
    if (appointment.userId) {
      let clientMessage = '';
      let notificationType = '';
      if (decision === 'accept') {
        clientMessage = `O seu pedido de consulta com ${appointment.professional?.firstName} para ${format(new Date(appointment.date), 'dd/MM/yyyy')} foi ACEITE! Por favor, proceda ao pagamento do sinal para confirmar.`;
        notificationType = 'APPOINTMENT_REQUEST_ACCEPTED_CLIENT';
      } else {
        clientMessage = `O seu pedido de consulta com ${appointment.professional?.firstName} para ${format(new Date(appointment.date), 'dd/MM/yyyy')} foi REJEITADO.`;
        notificationType = 'APPOINTMENT_REQUEST_REJECTED_CLIENT';
      }
      _internalCreateNotification({
        recipientUserId: appointment.userId,
        message: clientMessage,
        type: notificationType,
        relatedResourceId: appointment.id,
        relatedResourceType: 'appointment',
        link: decision === 'accept' ? `/meus-pagamentos${payQuery}` : `/calendario`
      });
    }

    // Email ao cliente ou visitante quando staff aceita ou rejeita (inclui link para pagamento)
    const recipientEmail = appointment.guestEmail || (appointment.client && appointment.client.email);
    if (recipientEmail && (sendGuestAppointmentAccepted || sendGuestAppointmentRejected)) {
      const professionalName = appointment.professional ? `${appointment.professional.firstName} ${appointment.professional.lastName}` : 'o profissional';
      const timeStr = String(appointment.time).substring(0, 5);
      const guestName = appointment.guestName || (appointment.client ? `${appointment.client.firstName} ${appointment.client.lastName}` : null) || 'Visitante';
      const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
      let paymentUrl;
      if (signalPaymentCreated) {
        if (appointment.guestEmail || appointment.guestPhone) {
          const token = tryCreatePublicPaymentToken({ paymentId: signalPaymentCreated.id, email: recipientEmail });
          paymentUrl = token ? `${frontendUrl}/pagar?token=${token}` : undefined;
        } else {
          paymentUrl = `${frontendUrl}/meus-pagamentos?pay=${signalPaymentCreated.id}`;
        }
      }
      const totalCost = appointment.totalCost != null ? parseFloat(appointment.totalCost) : null;
      const signalAmount = totalCost != null ? parseFloat((totalCost * 0.25).toFixed(2)) : null;

      setImmediate(() => {
        if (decision === 'accept') {
          if (sendGuestAppointmentAccepted) {
            sendGuestAppointmentAccepted({
              to: recipientEmail,
              guestName,
              professionalName,
              date: appointment.date,
              time: timeStr,
              totalCost: totalCost || undefined,
              signalAmount: signalAmount || undefined,
              paymentUrl: paymentUrl || undefined,
            }).catch(err => console.error('Erro ao enviar email de consulta aceite:', err));
          }
        } else {
          if (sendGuestAppointmentRejected) {
            sendGuestAppointmentRejected({
              to: recipientEmail,
              guestName,
              professionalName,
              date: appointment.date,
              time: timeStr,
            }).catch(err => console.error('Erro ao enviar email de consulta rejeitada:', err));
          }
        }
      });
    }

    res.status(200).json({
      message: `Pedido de consulta ${decision === 'accept' ? 'aceite. Aguarda pagamento do sinal pelo cliente.' : 'rejeitado'} com sucesso.`,
      appointment: updatedAppointmentWithDetails
    });

  } catch (error) {
    console.error('Erro (staff) ao responder a pedido de consulta:', error);
    if (error.name === 'SequelizeValidationError') {
        return res.status(400).json({ message: 'Erro de validação.', errors: error.errors.map(e => e.message) });
    }
    res.status(500).json({ message: 'Erro interno do servidor ao responder ao pedido.', error: error.message });
  }
};

/** POST /appointments/:id/propose-reschedule - Staff propõe nova data/hora; envia email com link para o cliente/visitante confirmar. */
const proposeAppointmentReschedule = async (req, res) => {
  const appointmentId = req.params.id;
  const { proposedDate, proposedTime } = req.body;
  const staffId = req.staff.id;

  if (!proposedDate || !proposedTime) {
    return res.status(400).json({ message: 'Data e hora propostas são obrigatórias.' });
  }

  try {
    const appointment = await db.Appointment.findByPk(appointmentId, {
      include: [{ model: db.Staff, as: 'professional' }, { model: db.User, as: 'client', attributes: ['id', 'firstName', 'lastName', 'email'] }],
    });
    if (!appointment) return res.status(404).json({ message: 'Consulta não encontrada.' });
    if (appointment.staffId !== staffId && req.staff.role !== 'admin') {
      return res.status(403).json({ message: 'Não tem permissão para propor reagendamento desta consulta.' });
    }
    if (appointment.status !== 'pendente_aprovacao_staff') {
      return res.status(400).json({ message: 'Só é possível propor reagendamento para pedidos pendentes de aprovação.' });
    }

    const recipientEmail = appointment.guestEmail || (appointment.client && appointment.client.email);
    if (!recipientEmail) {
      return res.status(400).json({ message: 'Não há email associado a esta consulta para enviar a proposta.' });
    }

    const conflict = await checkForStaffAppointmentConflict(
      appointment.staffId,
      proposedDate,
      String(proposedTime).substring(0, 5),
      appointment.durationMinutes,
      appointment.id
    );
    if (conflict) {
      return res.status(409).json({ message: 'O horário proposto já está ocupado. Escolha outra data/hora.' });
    }

    const token = db.AppointmentRescheduleProposal.generateToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await db.AppointmentRescheduleProposal.create({
      appointmentId: appointment.id,
      proposedDate,
      proposedTime: String(proposedTime).substring(0, 5),
      token,
      expiresAt,
    });

    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
    const confirmUrl = `${frontendUrl}/confirmar-reagendamento-consulta?token=${token}`;
    const professionalName = appointment.professional ? `${appointment.professional.firstName} ${appointment.professional.lastName}` : 'o profissional';
    const guestName = appointment.guestName || (appointment.client ? `${appointment.client.firstName} ${appointment.client.lastName}` : 'Visitante');

    setImmediate(() => {
      if (sendGuestAppointmentRescheduleProposed) {
        sendGuestAppointmentRescheduleProposed({
          to: recipientEmail,
          guestName,
          professionalName,
          proposedDate,
          proposedTime: String(proposedTime).substring(0, 5),
          confirmUrl,
        }).catch(err => console.error('Erro ao enviar email de proposta de reagendamento:', err));
      }
    });

    res.status(200).json({
      message: 'Proposta de reagendamento enviada por email. O cliente/visitante deve confirmar pelo link recebido.',
    });
  } catch (error) {
    console.error('Erro ao propor reagendamento de consulta:', error);
    res.status(500).json({ message: 'Erro interno ao propor reagendamento.', error: error.message });
  }
};

const getTodayAppointmentsCount = async (req, res) => {
  try {
    const today = format(new Date(), 'yyyy-MM-dd');
    const whereClause = {
      date: today,
      status: { [Op.notIn]: ['disponível', 'cancelada_pelo_cliente', 'cancelada_pelo_staff', 'rejeitada_pelo_staff'] }
    };
    if (req.staff && req.staff.role !== 'admin') {
      whereClause.staffId = req.staff.id;
    }
    const count = await db.Appointment.count({
      where: whereClause,
    });
    res.status(200).json({ todayAppointmentsCount: count || 0 });
  } catch (error) {
    console.error('Erro ao obter contagem de consultas de hoje:', error);
    res.status(500).json({ message: 'Erro interno do servidor.', error: error.message });
  }
};

const getAvailableSlotsForProfessional = async (req, res) => {
  const { date, staffId, durationMinutes } = req.query;

  if (!date || !staffId || !durationMinutes) {
    return res.status(400).json({ message: 'Data, ID do profissional e duração são obrigatórios.' });
  }

  const professionalId = parseInt(staffId);
  const slotDuration = parseInt(durationMinutes);

  try {
    const availableSlots = await computeAvailableSlotsForStaffDate({
      staffId: professionalId,
      date,
      durationMinutes: slotDuration,
    });
    res.status(200).json(availableSlots);

  } catch (error) {
    console.error('Erro detalhado ao gerar horários disponíveis:', error);
    res.status(500).json({ message: 'Erro interno do servidor ao gerar horários.', errorDetails: error.message });
  }
};

module.exports = {
  computeAvailableSlotsForStaffDate,
  checkForStaffAppointmentConflict,
  getStaffIdsSharingOffice,
  internalCreateSignalPayment,
  adminCreateAppointment,
  getAllAppointments,
  getAppointmentById,
  adminUpdateAppointment,
  adminDeleteAppointment,
  clientBookAppointment,
  clientCancelAppointmentBooking,
  clientRequestAppointment,
  staffRespondToAppointmentRequest,
  proposeAppointmentReschedule,
  getTodayAppointmentsCount,
  getAvailableSlotsForProfessional,
};