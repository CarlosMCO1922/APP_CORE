const db = require('../models');
const { Op } = require('sequelize');
const { trainingStartMillis } = require('../utils/trainingScheduleTime');
const { sendWhatsAppText } = require('../services/whatsappService');
const {
  buildPaymentUrl,
  buildRemainingPaymentWhatsAppBody,
} = require('../utils/paymentWhatsApp');
const { ensureRemainingAppointmentPayment } = require('../controllers/paymentController');

/**
 * ~30 min após a hora de início da consulta confirmada:
 * envia WhatsApp com link para pagar o restante (75%).
 * Janela: start ∈ [now-40min, now-20min]  (≈ 30 min após o início ±10 min).
 * Idempotente via Payment.pendingWhatsAppSentAt no pagamento consulta_fisioterapia.
 */
async function runRemainingPaymentWhatsAppReminders() {
  const now = Date.now();
  const offsetMs = 30 * 60 * 1000;
  const windowMs = 10 * 60 * 1000;
  const target = now - offsetMs;

  const appointments = await db.Appointment.findAll({
    where: {
      status: { [Op.in]: ['confirmada', 'concluída'] },
      signalPaid: true,
      userId: { [Op.ne]: null },
    },
    include: [
      {
        model: db.User,
        as: 'client',
        attributes: ['id', 'firstName', 'phone', 'email', 'isExternalClient'],
        required: false,
      },
    ],
    order: [['date', 'ASC'], ['time', 'ASC']],
    limit: 300,
  });

  for (const appt of appointments) {
    const startMs = trainingStartMillis(appt.date, appt.time);
    if (Number.isNaN(startMs)) continue;
    if (startMs < target - windowMs || startMs > target + windowMs) continue;

    let remaining = await db.Payment.findOne({
      where: {
        relatedResourceType: 'appointment',
        relatedResourceId: appt.id,
        category: 'consulta_fisioterapia',
        userId: appt.userId,
        status: { [Op.in]: ['pendente', 'pago'] },
      },
    });

    if (!remaining) {
      remaining = await ensureRemainingAppointmentPayment(appt, appt.staffId);
    }

    if (!remaining || remaining.status !== 'pendente') continue;
    if (remaining.pendingWhatsAppSentAt) continue;

    const phone = appt.client?.phone || appt.guestPhone;
    if (!phone) {
      remaining.pendingWhatsAppSentAt = new Date();
      await remaining.save();
      continue;
    }

    const guestEmail = appt.guestEmail || (appt.client?.isExternalClient ? appt.client.email : null);
    const paymentUrl = buildPaymentUrl(remaining, {
      guestEmail,
      preferPublic: !!appt.guestEmail || !!appt.client?.isExternalClient,
    });

    const body = buildRemainingPaymentWhatsAppBody({
      clientName: appt.guestName || appt.client?.firstName,
      appointmentDate: appt.date,
      appointmentTime: appt.time,
      remainingAmount: remaining.amount,
      paymentUrl,
    });

    const sent = await sendWhatsAppText({ to: phone, body });
    if (sent.ok || sent.skipped) {
      remaining.pendingWhatsAppSentAt = new Date();
      await remaining.save();
    }
  }
}

module.exports = {
  runRemainingPaymentWhatsAppReminders,
};
