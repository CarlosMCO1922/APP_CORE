// src/pages/admin/AdminManageAppointmentsPage.js
import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import styled, { css } from 'styled-components';
import { useAuth } from '../../context/AuthContext';
import {
    getAllAppointments,
    adminCreateAppointment,
    adminUpdateAppointment,
    adminDeleteAppointment
} from '../../services/appointmentService';
import { adminGetAllStaff } from '../../services/staffService';
import { adminGetAllUsers } from '../../services/userService';
import { FaCalendarCheck, FaPlus, FaEdit, FaTrashAlt, FaTimes, FaFilter, FaListUl } from 'react-icons/fa';
import BackArrow from '../../components/BackArrow';
import ConfirmationModal from '../../components/Common/ConfirmationModal';
import EmptyState from '../../components/Common/EmptyState';
import ClientTypeaheadSelect from '../../components/Common/ClientTypeaheadSelect';

// --- Styled Components ---
const PageContainer = styled.div`
  background-color: ${({ theme }) => theme.colors.background};
  color: ${({ theme }) => theme.colors.textMain};
  min-height: 100vh;
  padding: 20px clamp(15px, 4vw, 40px);
  font-family: ${({ theme }) => theme.fonts.main};
`;

const HeaderContainer = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 15px;
  flex-wrap: wrap; 
  gap: 15px;
`;

const Title = styled.h1`
  font-size: clamp(1.8rem, 4vw, 2.4rem); 
  color: ${({ theme }) => theme.colors.primary};
  margin: 0;
`;

const CreateButton = styled.button`
  background-color: ${({ theme }) => theme.colors.primary};
  color: ${({ theme }) => theme.colors.textDark};
  padding: 10px 18px;
  border-radius: ${({ theme }) => theme.borderRadius};
  text-decoration: none;
  font-weight: 600;
  border: none;
  cursor: pointer;
  transition: background-color 0.2s ease, transform 0.15s ease;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.9rem;

  &:hover {
    background-color: ${({ theme }) => theme.colors.primaryHover};
    transform: translateY(-2px);
  }
  @media (max-width: 480px) {
    width: 100%; 
    justify-content: center;
    font-size: 1rem;
    padding: 12px;
  }
`;


const HeaderActions = styled.div`
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
  @media (max-width: 480px) { width: 100%; }
`;

const FilterToggleButton = styled.button`
  background-color: ${({ theme }) => theme.colors.buttonSecondaryBg};
  color: ${({ theme }) => theme.colors.textMain};
  padding: 10px 14px;
  border-radius: ${({ theme }) => theme.borderRadius};
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  cursor: pointer;
  transition: background-color 0.2s ease, transform 0.15s ease, border-color 0.2s ease;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 0.9rem;

  &:hover {
    background-color: ${({ theme }) => theme.colors.buttonSecondaryHoverBg};
    border-color: ${({ theme }) => theme.colors.primary};
    transform: translateY(-1px);
  }

  @media (max-width: 480px) {
    flex: 1;
    justify-content: center;
    padding: 12px;
  }
`;

const FiltersContainer = styled.div`
  background-color: ${({ theme }) => theme.colors.cardBackground};
  padding: 15px 20px;
  border-radius: ${({ theme }) => theme.borderRadius};
  box-shadow: ${({ theme }) => theme.boxShadow};
  margin-bottom: 18px;
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  align-items: flex-end;
`;

const FilterGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1 1 180px;
  min-width: 160px;
`;

const FilterLabel = styled.label`
  font-size: 0.8rem;
  color: ${({ theme }) => theme.colors.textMuted};
  font-weight: 600;
`;

const FilterInput = styled.input`
  padding: 9px 12px;
  background-color: ${({ theme }) => theme.colors.inputBg};
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  border-radius: ${({ theme }) => theme.borderRadius};
  color: ${({ theme }) => theme.colors.textMain};
  font-size: 0.9rem;
`;

const FilterSelect = styled.select`
  padding: 9px 12px;
  background-color: ${({ theme }) => theme.colors.inputBg};
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  border-radius: ${({ theme }) => theme.borderRadius};
  color: ${({ theme }) => theme.colors.textMain};
  font-size: 0.9rem;
`;

const FilterActions = styled.div`
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
`;

const FilterButton = styled.button`
  background-color: ${({ theme, primary }) => primary ? theme.colors.primary : theme.colors.buttonSecondaryBg};
  color: ${({ theme, primary }) => primary ? theme.colors.textDark : theme.colors.textMain};
  border: none;
  border-radius: ${({ theme }) => theme.borderRadius};
  cursor: pointer;
  font-weight: 700;
  font-size: 0.9rem;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 9px 18px;
  transition: background-color 0.2s ease, transform 0.15s ease;

  &:hover { opacity: 0.92; transform: translateY(-1px); }
`;

const AppointmentsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 14px;

  @media (max-width: 480px) {
    grid-template-columns: 1fr;
    gap: 10px;
  }
`;

const AppointmentCard = styled.div`
  background-color: ${({ theme }) => theme.colors.cardBackground};
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  border-radius: ${({ theme }) => theme.borderRadius};
  box-shadow: ${({ theme }) => theme.boxShadow};
  overflow: hidden;
`;

const CardHeader = styled.div`
  padding: 12px 14px;
  display: flex;
  gap: 10px;
  justify-content: space-between;
  align-items: flex-start;
  border-bottom: 1px solid ${({ theme }) => theme.colors.cardBorder};
`;

const CardTitleBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
`;

const CardTitle = styled.div`
  font-weight: 800;
  font-size: 0.98rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const CardSubtitle = styled.div`
  font-size: 0.82rem;
  color: ${({ theme }) => theme.colors.textMuted};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const Pill = styled.span`
  padding: 4px 8px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 800;
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  color: ${({ theme }) => theme.colors.textMain};
  background: ${({ theme }) => theme.colors.buttonSecondaryBg};
  white-space: nowrap;
`;

const CardBody = styled.div`
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const InfoRow = styled.div`
  display: grid;
  grid-template-columns: 92px 1fr;
  gap: 10px;
  align-items: center;
  font-size: 0.85rem;
`;

const InfoLabel = styled.span`
  color: ${({ theme }) => theme.colors.textMuted};
`;

const InfoValue = styled.span`
  color: ${({ theme }) => theme.colors.textMain};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const CardFooter = styled.div`
  padding: 12px 14px;
  border-top: 1px solid ${({ theme }) => theme.colors.cardBorder};
  display: flex;
  gap: 10px;
  justify-content: flex-end;
  flex-wrap: wrap;

  @media (max-width: 1100px) {
    display: grid;
    grid-template-columns: 1fr 1fr;
    & > button {
      flex: none;
      justify-content: center;
      min-height: 44px;
    }
  }
`;

const ActionButtonContainer = styled.div`
  display: flex;
  gap: 8px;
  justify-content: flex-end;
`;

const ActionButton = styled.button`
  padding: 6px 10px;
  font-size: 0.8rem;
  border-radius: 5px;
  cursor: pointer;
  border: none;
  transition: background-color 0.2s ease, transform 0.15s ease;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  
  background-color: ${props => {
    if (props.danger) return props.theme.colors.error;
    if (props.secondary) return props.theme.colors.buttonSecondaryBg;
    return props.theme.colors.primary;
  }};
  color: ${props => (props.danger ? props.theme.colors.textOnError : props.secondary ? props.theme.colors.textMain : props.theme.colors.textDark)};

  &:hover:not(:disabled) {
    opacity: 0.85;
    transform: translateY(-1px);
  }
  &:disabled {
    background-color: ${({ theme }) => theme.colors.disabledBg};
    color: ${({ theme }) => theme.colors.disabledText};
    cursor: not-allowed;
  }

  @media (max-width: 480px) {
    padding: 10px 12px;
    justify-content: center;

    span {
      display: none;
    }
  }
`;

const MessageBaseStyles = css` 
  text-align: center;
  padding: 12px 18px;
  margin: 20px auto;
  border-radius: ${({ theme }) => theme.borderRadius};
  border-width: 1px;
  border-style: solid;
  max-width: 600px;
  font-size: 0.9rem;
  font-weight: 500;
`;
const LoadingText = styled.p`
  ${MessageBaseStyles}
  color: ${({ theme }) => theme.colors.primary};
  border-color: transparent;
  background: transparent;
`;
const ErrorText = styled.p`
  ${MessageBaseStyles}
  color: ${({ theme }) => theme.colors.error};
  background-color: ${({ theme }) => theme.colors.errorBg};
  border-color: ${({ theme }) => theme.colors.error};
`;
const MessageText = styled.p`
  ${MessageBaseStyles}
  color: ${({ theme }) => theme.colors.success};
  background-color: ${({ theme }) => theme.colors.successBg};
  border-color: ${({ theme }) => theme.colors.success};
`;

// Modal Styled Components
const ModalOverlay = styled.div`
  position: fixed; top: 0; left: 0; right: 0; bottom: 0;
  background-color: ${({ theme }) => theme.colors.overlayBg}; display: flex;
  justify-content: center; align-items: center;
  z-index: 1050; padding: 20px;
`;
const ModalContent = styled.div`
  background-color: ${({ theme }) => theme.colors.cardBackgroundDarker};
  padding: clamp(25px, 4vw, 35px);
  border-radius: 10px; width: 100%;
  max-width: 550px; box-shadow: 0 8px 25px rgba(0,0,0,0.6);
  position: relative; max-height: 90vh; overflow-y: auto;
`;
const ModalTitle = styled.h2`
  color: ${({ theme }) => theme.colors.primary};
  margin-top: 0; margin-bottom: 20px;
  font-size: clamp(1.4rem, 3.5vw, 1.7rem);
  font-weight: 600; text-align: center;
  padding-bottom: 15px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.cardBorder};
`;
const ModalForm = styled.form` display: flex; flex-direction: column; gap: 15px; `;
const ModalLabel = styled.label`
  font-size: 0.85rem; color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 4px; display: block; font-weight: 500;
`;
const ModalInput = styled.input`
  padding: 10px 14px; background-color: ${({ theme }) => theme.colors.inputBg};
  border: 1px solid ${({ theme }) => theme.colors.inputBorder};
  border-radius: ${({ theme }) => theme.borderRadius};
  color: ${({ theme }) => theme.colors.inputText}; font-size: 0.95rem;
  width: 100%;
  transition: border-color 0.2s, box-shadow 0.2s;
  &:focus { outline: none; border-color: ${({ theme }) => theme.colors.primary}; box-shadow: 0 0 0 2px ${({ theme }) => theme.colors.primaryFocusRing}; }
`;
const ModalTextarea = styled.textarea`
  padding: 10px 14px; background-color: ${({ theme }) => theme.colors.inputBg};
  border: 1px solid ${({ theme }) => theme.colors.inputBorder};
  border-radius: ${({ theme }) => theme.borderRadius};
  color: ${({ theme }) => theme.colors.inputText}; font-size: 0.95rem;
  width: 100%; min-height: 80px; resize: vertical;
  transition: border-color 0.2s, box-shadow 0.2s;
  &:focus { outline: none; border-color: ${({ theme }) => theme.colors.primary}; box-shadow: 0 0 0 2px ${({ theme }) => theme.colors.primaryFocusRing}; }
`;
const ModalSelect = styled.select`
  padding: 10px 14px; background-color: ${({ theme }) => theme.colors.inputBg};
  border: 1px solid ${({ theme }) => theme.colors.inputBorder};
  border-radius: ${({ theme }) => theme.borderRadius};
  color: ${({ theme }) => theme.colors.inputText}; font-size: 0.95rem;
  width: 100%;
  transition: border-color 0.2s, box-shadow 0.2s;
  &:focus { outline: none; border-color: ${({ theme }) => theme.colors.primary}; box-shadow: 0 0 0 2px ${({ theme }) => theme.colors.primaryFocusRing}; }
`;
const ModalActions = styled.div`
  display: flex; flex-direction: column; gap: 10px;
  margin-top: 25px; padding-top: 15px;
  border-top: 1px solid ${({ theme }) => theme.colors.cardBorder};
  @media (min-width: 480px) { flex-direction: row; justify-content: flex-end; }
`;
const ModalButton = styled(ActionButton)` 
  font-size: 0.9rem; 
  padding: 10px 18px;
  gap: 6px;
  width: 100%;
  @media (min-width: 480px) { width: auto; }
`;
const CloseButton = styled.button`
  position: absolute; top: 10px; right: 10px; background: transparent; border: none;
  color: ${({ theme }) => theme.colors.textMuted}; font-size: 1.8rem; cursor: pointer; line-height: 1; padding: 8px;
  transition: color 0.2s, transform 0.2s; border-radius: 50%;
  &:hover { color: ${({ theme }) => theme.colors.textMain}; transform: scale(1.1); }
`;
const ModalErrorText = styled.p` 
  ${MessageBaseStyles}
  color: ${({ theme }) => theme.colors.error};
  background-color: ${({ theme }) => theme.colors.errorBg};
  border-color: ${({ theme }) => theme.colors.error};
  margin: -5px 0 10px 0; 
  text-align: left;      
  font-size: 0.8rem;    
  padding: 8px 12px;     
`;

const ClientRow = styled.div`
  display: flex;
  gap: 10px;
  align-items: center;
`;

const ClientModeButton = styled.button`
  height: 44px;
  width: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  background: ${({ $active, theme }) => ($active ? `${theme.colors.primary}22` : theme.colors.buttonSecondaryBg)};
  color: ${({ $active, theme }) => ($active ? theme.colors.primary : theme.colors.textMain)};
  cursor: pointer;
  transition: transform 0.12s ease, background-color 0.2s ease, border-color 0.2s ease;
  flex: 0 0 44px;

  &:hover {
    transform: translateY(-1px);
    border-color: ${({ theme }) => theme.colors.primary};
  }
`;

const initialAppointmentFormState = {
  date: '',
  time: '',
  staffId: '',
  clientMode: 'existing', // existing | guest
  userId: '',
  guestName: '',
  guestEmail: '',
  guestPhone: '',
  // status é definido no backend (staff cria => agendada; horário vago => disponível)
  durationMinutes: 60,
  totalCost: '',
};
const appointmentStatuses = [
    'disponível', 'agendada', 'confirmada', 'concluída',
    'cancelada_pelo_cliente', 'cancelada_pelo_staff',
    'não_compareceu', 'pendente_aprovacao_staff', 'rejeitada_pelo_staff'
];

const AdminManageAppointmentsPage = () => {
  const { authState } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [userList, setUserList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [currentAppointmentData, setCurrentAppointmentData] = useState(initialAppointmentFormState);
  const [currentAppointmentId, setCurrentAppointmentId] = useState(null);
  const [formLoading, setFormLoading] = useState(false);
  const [modalError, setModalError] = useState('');
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [appointmentToDelete, setAppointmentToDelete] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({ date: '', staffId: '', userId: '', status: '' });

  const fetchPageData = useCallback(async () => {
    if (authState.token) {
      try {
        setLoading(true); setError(''); setSuccessMessage('');
        const [appointmentsData, staffData, usersData] = await Promise.all([
          getAllAppointments(authState.token, {}),
          adminGetAllStaff(authState.token),
          adminGetAllUsers(authState.token)
        ]);
        // Ordenar por calendário: data asc, depois hora asc (alinhado com GET /appointments)
        const sortedAppointments = [...(appointmentsData || [])].sort((a, b) => {
          const aKey = `${a.date || ''} ${String(a.time || '00:00:00').substring(0, 8)}`;
          const bKey = `${b.date || ''} ${String(b.time || '00:00:00').substring(0, 8)}`;
          return aKey.localeCompare(bKey);
        });
        setAppointments(sortedAppointments);
        setStaffList(staffData.filter(s => ['physiotherapist', 'trainer', 'admin'].includes(s.role)));
        setUserList(usersData);

        // Default filtro de data: o dia mais recente com consultas, não posterior a hoje
        const todayIso = new Date().toISOString().split('T')[0];
        const datesOnOrBeforeToday = (appointmentsData || [])
          .map((a) => a.date)
          .filter((d) => d && d <= todayIso);
        const latestDateWithData =
          datesOnOrBeforeToday.length > 0 ? datesOnOrBeforeToday.reduce((max, d) => (d > max ? d : max)) : null;
        if (latestDateWithData) {
          setFilters(prev => ({ ...prev, date: prev.date || latestDateWithData }));
        }
      } catch (err) {
        setError(err.message || 'Não foi possível carregar os dados da página.');
      } finally {
        setLoading(false);
      }
    }
  }, [authState.token]);

  useEffect(() => { fetchPageData(); }, [fetchPageData]);

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters(prev => ({ ...prev, [name]: value }));
  };

  const clearFilters = () => {
    setFilters({ date: '', staffId: '', userId: '', status: '' });
  };

  const filteredAppointments = useMemo(() => {
    if (!Array.isArray(appointments)) return [];
    return appointments.filter(a => {
      if (filters.date && a.date !== filters.date) return false;
      if (filters.staffId && String(a.staffId || a.professional?.id || '') !== String(filters.staffId)) return false;
      if (filters.userId && String(a.userId || a.client?.id || '') !== String(filters.userId)) return false;
      if (filters.status && String(a.status || '') !== String(filters.status)) return false;
      return true;
    });
  }, [appointments, filters.date, filters.staffId, filters.userId, filters.status]);

  const handleOpenCreateModal = () => {
    setIsEditing(false); setCurrentAppointmentData(initialAppointmentFormState);
    setCurrentAppointmentId(null); setModalError(''); setShowModal(true);
  };

  const handleOpenEditModal = (appointment) => {
    setIsEditing(true);
    const hasUser = !!(appointment.userId || appointment.client?.id);
    const hasStoredGuest = !!(appointment.guestName || appointment.guestEmail || appointment.guestPhone);
    // Horário vago: começar em modo visitante (evita gravar sem guest* no body e o backend tratar como "limpar").
    const clientMode = hasStoredGuest ? 'guest' : hasUser ? 'existing' : 'guest';
    setCurrentAppointmentData({
      date: appointment.date,
      time: appointment.time ? appointment.time.substring(0,5) : '',
      staffId: appointment.staffId || (appointment.professional?.id || ''),
      clientMode,
      userId: appointment.userId || (appointment.client?.id || ''),
      guestName: appointment.guestName || '',
      guestEmail: appointment.guestEmail || '',
      guestPhone: appointment.guestPhone || '',
      status: appointment.status || 'disponível',
      durationMinutes: appointment.durationMinutes || 60,
      totalCost: appointment.totalCost === null || appointment.totalCost === undefined ? '' : String(appointment.totalCost),
    });
    setCurrentAppointmentId(appointment.id); setModalError(''); setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false); setCurrentAppointmentData(initialAppointmentFormState);
    setCurrentAppointmentId(null); setModalError('');
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setCurrentAppointmentData((prev) => {
      if (name === 'clientMode') {
        const next = { ...prev, clientMode: value };
        if (value === 'guest') {
          next.userId = '';
        } else {
          next.guestName = '';
          next.guestEmail = '';
          next.guestPhone = '';
        }
        return next;
      }
      if (name === 'userId' && value === '') {
        return { ...prev, userId: '', totalCost: '' };
      }
      return { ...prev, [name]: value };
    });
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormLoading(true); setModalError(''); setError(''); setSuccessMessage('');
    const guestName = String(currentAppointmentData.guestName || '').trim();
    const guestEmail = String(currentAppointmentData.guestEmail || '').trim();
    const guestPhone = String(currentAppointmentData.guestPhone || '').trim();
    const hasValidGuestPayload =
      guestName.length >= 2 && (!!guestEmail || !!guestPhone);
    const hasSelectedUser = !!String(currentAppointmentData.userId || '').trim();
    const isGuest =
      currentAppointmentData.clientMode === 'guest' ||
      (hasValidGuestPayload && !hasSelectedUser);
    const totalCostParsed = currentAppointmentData.totalCost !== '' && !isNaN(parseFloat(currentAppointmentData.totalCost))
      ? parseFloat(currentAppointmentData.totalCost)
      : null;

    if (isGuest && !hasValidGuestPayload) {
      setModalError('Para visitante: nome e pelo menos um contacto (email ou telemóvel) são obrigatórios.');
      setFormLoading(false);
      return;
    }

    const dataToSend = {
      date: currentAppointmentData.date,
      time: currentAppointmentData.time.length === 5 ? `${currentAppointmentData.time}:00` : currentAppointmentData.time,
      staffId: currentAppointmentData.staffId ? parseInt(currentAppointmentData.staffId, 10) : null,
      userId: (!isGuest && currentAppointmentData.userId) ? parseInt(currentAppointmentData.userId, 10) : null,
      durationMinutes: parseInt(currentAppointmentData.durationMinutes, 10),
      totalCost: ((currentAppointmentData.userId || isGuest) && totalCostParsed != null) ? totalCostParsed : null,
      // status é definido no backend
      category: 'FISIOTERAPIA',
      ...(isGuest ? { guestName, guestEmail: guestEmail || null, guestPhone: guestPhone || null } : {}),
    };

    if (!dataToSend.staffId) {
        setModalError("Por favor, selecione um profissional.");
        setFormLoading(false); return;
    }
    if ((dataToSend.userId || isGuest) && (dataToSend.totalCost === null || dataToSend.totalCost <= 0)) {
        setModalError("Custo total (positivo) é obrigatório ao atribuir um cliente.");
        setFormLoading(false); return;
    }
    if (isNaN(dataToSend.durationMinutes) || dataToSend.durationMinutes <= 0) {
        setModalError("Duração deve ser um número positivo.");
        setFormLoading(false); return;
    }

    try {
      if (isEditing) {
        await adminUpdateAppointment(currentAppointmentId, dataToSend, authState.token);
        setSuccessMessage('Consulta atualizada com sucesso!');
      } else {
        await adminCreateAppointment(dataToSend, authState.token);
        setSuccessMessage('Consulta criada com sucesso! Pagamento de sinal pendente (se aplicável).');
      }
      fetchPageData(); handleCloseModal();
    } catch (err) {
      setModalError(err.message || `Falha ao ${isEditing ? 'atualizar' : 'criar'} consulta.`);
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteAppointment = (appointmentId) => {
    setAppointmentToDelete(appointmentId);
    setShowDeleteConfirmModal(true);
  };

  const handleDeleteAppointmentConfirm = async () => {
    if (!appointmentToDelete) return;
    setDeleteLoading(true);
    setError(''); 
    setSuccessMessage('');
    setShowDeleteConfirmModal(false);
    try {
      await adminDeleteAppointment(appointmentToDelete, authState.token);
      setSuccessMessage('Consulta eliminada com sucesso.');
      setAppointmentToDelete(null);
      fetchPageData();
    } catch (err) {
      setError(err.message || 'Falha ao eliminar consulta.');
      setAppointmentToDelete(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  if (loading && !showModal) {
    return <PageContainer><LoadingText>A carregar consultas...</LoadingText></PageContainer>;
  }

  return (
    <PageContainer>
      <HeaderContainer>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <BackArrow to="/admin/dashboard" />
          <Title>Consultas</Title>
        </div>
        <HeaderActions>
          <FilterToggleButton type="button" onClick={() => setShowFilters(v => !v)}>
            <FaFilter /> {showFilters ? 'Fechar Filtros' : 'Filtros'}
          </FilterToggleButton>
          <CreateButton onClick={handleOpenCreateModal}><FaPlus /> Nova Consulta</CreateButton>
        </HeaderActions>
      </HeaderContainer>

      {error && (
        <EmptyState title={error} actionLabel="Tentar outra vez" onAction={fetchPageData} />
      )}
      {successMessage && <MessageText>{successMessage}</MessageText>}

      {showFilters && (
        <FiltersContainer>
          <FilterGroup>
            <FilterLabel htmlFor="apptDateFilter">Data</FilterLabel>
            <FilterInput type="date" id="apptDateFilter" name="date" value={filters.date} onChange={handleFilterChange} />
          </FilterGroup>
          <FilterGroup>
            <FilterLabel htmlFor="apptStaffFilter">Profissional</FilterLabel>
            <FilterSelect id="apptStaffFilter" name="staffId" value={filters.staffId} onChange={handleFilterChange}>
              <option value="">Todos</option>
              {staffList.map(s => (
                <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>
              ))}
            </FilterSelect>
          </FilterGroup>
          <FilterGroup>
            <FilterLabel htmlFor="apptUserFilter">Cliente</FilterLabel>
            <div style={{ minWidth: 0 }}>
              <ClientTypeaheadSelect
                key={`appt-filter-user-${filters.userId || 'none'}`}
                id="apptUserFilter"
                name="userId"
                users={userList}
                value={filters.userId}
                onChange={handleFilterChange}
                placeholder="Todos — escreve 3+ letras para filtrar"
              />
            </div>
          </FilterGroup>
          <FilterGroup>
            <FilterLabel htmlFor="apptStatusFilter">Status</FilterLabel>
            <FilterSelect id="apptStatusFilter" name="status" value={filters.status} onChange={handleFilterChange}>
              <option value="">Todos</option>
              {appointmentStatuses.map(st => (
                <option key={st} value={st}>{st.replace(/_/g, ' ')}</option>
              ))}
            </FilterSelect>
          </FilterGroup>
          <FilterActions>
            <FilterButton type="button" primary onClick={() => setShowFilters(false)}>
              <FaFilter /> Aplicar
            </FilterButton>
            <FilterButton type="button" onClick={clearFilters}>
              <FaTimes /> Limpar
            </FilterButton>
          </FilterActions>
        </FiltersContainer>
      )}

      {filteredAppointments.length > 0 ? (
        <AppointmentsGrid>
          {filteredAppointments.map(appt => {
            const dateText = appt.date ? new Date(appt.date).toLocaleDateString('pt-PT') : 'N/A';
            const timeText = appt.time ? appt.time.substring(0, 5) : 'N/A';
            const professionalText = appt.professional ? `${appt.professional.firstName} ${appt.professional.lastName}` : 'N/A';
            const clientText = appt.client
              ? `${appt.client.firstName} ${appt.client.lastName}`.trim()
              : (appt.guestName ? `${String(appt.guestName).trim()} (visitante)` : '(Vago)');
            const costText = appt.totalCost ? Number(appt.totalCost).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' }) : 'N/A';
            const statusText = appt.status ? appt.status.replace(/_/g, ' ') : 'N/A';

            return (
              <AppointmentCard key={appt.id}>
                <CardHeader>
                  <CardTitleBlock>
                    <CardTitle title={`${dateText} • ${timeText}`}>{dateText} • {timeText}</CardTitle>
                    <CardSubtitle title={professionalText}>{professionalText}</CardSubtitle>
                  </CardTitleBlock>
                  <Pill title={statusText}>{statusText}</Pill>
                </CardHeader>

                <CardBody>
                  <InfoRow>
                    <InfoLabel>ID</InfoLabel>
                    <InfoValue title={String(appt.id)}>{appt.id}</InfoValue>
                  </InfoRow>
                  <InfoRow>
                    <InfoLabel>Cliente</InfoLabel>
                    <InfoValue title={clientText}>{clientText}</InfoValue>
                  </InfoRow>
                  <InfoRow>
                    <InfoLabel>Duração</InfoLabel>
                    <InfoValue title={`${appt.durationMinutes} min`}>{appt.durationMinutes} min</InfoValue>
                  </InfoRow>
                  <InfoRow>
                    <InfoLabel>Custo</InfoLabel>
                    <InfoValue title={costText}>{costText}</InfoValue>
                  </InfoRow>
                  <InfoRow>
                    <InfoLabel>Sinal</InfoLabel>
                    <InfoValue title={appt.userId ? (appt.signalPaid ? 'Sim' : 'Não') : 'N/A'}>
                      {appt.userId ? (appt.signalPaid ? 'Sim' : 'Não') : 'N/A'}
                    </InfoValue>
                  </InfoRow>
                </CardBody>

                <CardFooter>
                  <ActionButton secondary onClick={() => handleOpenEditModal(appt)} title="Editar" aria-label="Editar">
                    <FaEdit />
                    <span style={{ marginLeft: 6 }}>Editar</span>
                  </ActionButton>
                  <ActionButton danger onClick={() => handleDeleteAppointment(appt.id)} title="Eliminar" aria-label="Eliminar">
                    <FaTrashAlt />
                    <span style={{ marginLeft: 6 }}>Eliminar</span>
                  </ActionButton>
                </CardFooter>
              </AppointmentCard>
            );
          })}
        </AppointmentsGrid>
      ) : (
        <EmptyState
          title={filters.date || filters.staffId || filters.userId || filters.status
            ? 'Nenhuma consulta com estes filtros.'
            : 'Ainda não há consultas.'}
          actionLabel={filters.date || filters.staffId || filters.userId || filters.status
            ? 'Limpar filtros'
            : 'Nova consulta'}
          onAction={filters.date || filters.staffId || filters.userId || filters.status
            ? () => setFilters({ date: '', staffId: '', userId: '', status: '' })
            : handleOpenCreateModal}
        />
      )}

      {showModal && (
        <ModalOverlay onClick={handleCloseModal}>
          <ModalContent onClick={(e) => e.stopPropagation()}>
            <CloseButton onClick={handleCloseModal}><FaTimes /></CloseButton>
            <ModalTitle>{isEditing ? 'Editar Consulta' : 'Criar Nova Consulta'}</ModalTitle>
            {modalError && <ModalErrorText>{modalError}</ModalErrorText>}
            <ModalForm onSubmit={handleFormSubmit}>
              <ModalLabel htmlFor="dateAppt">Data*</ModalLabel>
              <ModalInput type="date" name="date" id="dateAppt" value={currentAppointmentData.date} onChange={handleFormChange} required />

              <ModalLabel htmlFor="timeAppt">Hora (HH:MM)*</ModalLabel>
              <ModalInput type="time" name="time" id="timeAppt" value={currentAppointmentData.time} onChange={handleFormChange} required />
              
              <ModalLabel htmlFor="durationMinutesAppt">Duração (minutos)*</ModalLabel>
              <ModalInput type="number" name="durationMinutes" id="durationMinutesAppt" value={currentAppointmentData.durationMinutes} onChange={handleFormChange} required min="1" />

              <ModalLabel htmlFor="staffIdAppt">Profissional*</ModalLabel>
              <ModalSelect name="staffId" id="staffIdAppt" value={currentAppointmentData.staffId} onChange={handleFormChange} required>
                <option value="">Selecione um profissional</option>
                {staffList.map(staff => (
                  <option key={staff.id} value={staff.id}>{staff.firstName} {staff.lastName} ({staff.role})</option>
                ))}
              </ModalSelect>

              <ModalLabel htmlFor="userIdAppt">Cliente (Opcional)</ModalLabel>
              <ClientRow>
                {currentAppointmentData.clientMode === 'existing' ? (
                  <ClientTypeaheadSelect
                    name="userId"
                    id="userIdAppt"
                    users={userList}
                    value={currentAppointmentData.userId}
                    onChange={handleFormChange}
                    placeholder="Horário vago ou pesquisa cliente (3+ letras)"
                    style={{ flex: 1, minWidth: 0 }}
                  />
                ) : (
                  <ModalInput
                    name="guestName"
                    value={currentAppointmentData.guestName}
                    onChange={handleFormChange}
                    placeholder="Nome do visitante"
                    style={{ flex: 1 }}
                  />
                )}
                <ClientModeButton
                  type="button"
                  title="Cliente existente"
                  aria-label="Cliente existente"
                  $active={currentAppointmentData.clientMode === 'existing'}
                  onClick={() => handleFormChange({ target: { name: 'clientMode', value: 'existing' } })}
                >
                  <FaListUl />
                </ClientModeButton>
                <ClientModeButton
                  type="button"
                  title="Visitante (sem conta)"
                  aria-label="Visitante (sem conta)"
                  $active={currentAppointmentData.clientMode === 'guest'}
                  onClick={() => handleFormChange({ target: { name: 'clientMode', value: 'guest' } })}
                >
                  <FaPlus />
                </ClientModeButton>
              </ClientRow>

              {currentAppointmentData.clientMode === 'guest' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 10 }}>
                  <div>
                    <ModalLabel>Email</ModalLabel>
                    <ModalInput name="guestEmail" value={currentAppointmentData.guestEmail} onChange={handleFormChange} placeholder="email@exemplo.com" />
                  </div>
                  <div>
                    <ModalLabel>Telemóvel</ModalLabel>
                    <ModalInput name="guestPhone" value={currentAppointmentData.guestPhone} onChange={handleFormChange} placeholder="912345678" />
                  </div>
                </div>
              )}
              
              {(currentAppointmentData.userId || currentAppointmentData.clientMode === 'guest') && (
                <>
                  <ModalLabel htmlFor="totalCostAppt">Custo Total (EUR)*</ModalLabel>
                  <ModalInput
                    type="number" name="totalCost" id="totalCostAppt"
                    value={currentAppointmentData.totalCost} onChange={handleFormChange}
                    placeholder="Ex: 50.00" step="0.01" min="0.01"
                  />
                </>
              )}
              
              {/* Status removido: consulta criada por staff assume-se agendada e emite sinal */}

              {/* Notas removidas para alinhar com o calendário geral */}

              <ModalActions>
                <ModalButton type="button" secondary onClick={handleCloseModal} disabled={formLoading}>Cancelar</ModalButton>
                <ModalButton type="submit" primary disabled={formLoading}>
                  <FaCalendarCheck style={{marginRight: '8px'}}/> {formLoading ? 'A guardar...' : (isEditing ? 'Guardar Alterações' : 'Criar Consulta')}
                </ModalButton>
              </ModalActions>
            </ModalForm>
          </ModalContent>
        </ModalOverlay>
      )}

      <ConfirmationModal
        isOpen={showDeleteConfirmModal}
        onClose={() => {
          if (!deleteLoading) {
            setShowDeleteConfirmModal(false);
            setAppointmentToDelete(null);
          }
        }}
        onConfirm={handleDeleteAppointmentConfirm}
        title="Eliminar Consulta"
        message={appointmentToDelete ? `Tens a certeza que queres eliminar a consulta ID ${appointmentToDelete}?` : ''}
        confirmText="Eliminar"
        cancelText="Cancelar"
        danger={true}
        loading={deleteLoading}
      />
    </PageContainer>
  );
};

export default AdminManageAppointmentsPage;