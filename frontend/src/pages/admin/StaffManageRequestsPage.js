// src/pages/admin/StaffManageRequestsPage.js
import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import BackArrow from '../../components/BackArrow';
import styled from 'styled-components';
import { useAuth } from '../../context/AuthContext';
import { getAllAppointments, staffRespondToRequest, proposeAppointmentReschedule } from '../../services/appointmentService';
import { FaUserCircle, FaClock, FaCalendarDay, FaStickyNote, FaCheckCircle, FaTimesCircle, FaCalendarAlt, FaFilter, FaTimes } from 'react-icons/fa';
import ConfirmationModal from '../../components/Common/ConfirmationModal';
import EmptyState from '../../components/Common/EmptyState';

// --- Styled Components ---
const PageContainer = styled.div`
  background-color: ${props => props.theme.colors.background};
  color: ${props => props.theme.colors.textMain};
  min-height: 100vh;
  padding: 20px 40px;
  font-family: ${props => props.theme.fonts.main};

  @media (max-width: 768px) {
    padding: 20px 15px;
  }
`;

const HeaderSection = styled.div`
  text-align: center;
  margin-bottom: 30px;
`;

const HeaderBar = styled.div`
  display: grid;
  grid-template-columns: 44px 1fr auto;
  align-items: center;
  gap: 12px;
  max-width: 900px;
  margin: 0 auto;
`;

const Title = styled.h1`
  font-size: 2.5rem;
  color: ${props => props.theme.colors.primary};
  margin-bottom: 10px;
  font-weight: 700;
`;

const FiltersToggleRow = styled.div`
  display: flex;
  justify-content: center;
  margin-bottom: 16px;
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
  font-weight: 700;
  font-size: 0.9rem;

  &:hover {
    background-color: ${({ theme }) => theme.colors.buttonSecondaryHoverBg};
    border-color: ${({ theme }) => theme.colors.primary};
    transform: translateY(-1px);
  }
`;

const FiltersContainer = styled.div`
  background-color: ${({ theme }) => theme.colors.cardBackground};
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  border-radius: ${({ theme }) => theme.borderRadius};
  box-shadow: ${({ theme }) => theme.boxShadow};
  padding: 16px;
  margin: 0 auto 22px auto;
  max-width: 900px;
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  align-items: flex-end;
`;

const FilterGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1 1 220px;
  min-width: 200px;
`;

const FilterLabel = styled.label`
  font-size: 0.8rem;
  color: ${({ theme }) => theme.colors.textMuted};
  font-weight: 700;
`;

const FilterInput = styled.input`
  padding: 9px 12px;
  background-color: ${({ theme }) => theme.colors.buttonSecondaryBg};
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  border-radius: 8px;
  color: ${({ theme }) => theme.colors.textMain};
  font-size: 0.9rem;
`;

const FilterActions = styled.div`
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
`;

const FilterButton = styled.button`
  background-color: ${({ theme, primary }) => primary ? theme.colors.primary : theme.colors.buttonSecondaryBg};
  color: ${({ theme, primary }) => primary ? theme.colors.textDark : theme.colors.textMain};
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 800;
  font-size: 0.9rem;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 9px 18px;
  transition: background-color 0.2s ease, transform 0.15s ease;

  &:hover { opacity: 0.92; transform: translateY(-1px); }
`;



const LoadingText = styled.p`
  font-size: 1.2rem;
  text-align: center;
  padding: 30px;
  color: ${props => props.theme.colors.primary};
  font-weight: 500;
`;

const MessageBase = styled.p`
  text-align: center;
  padding: 15px 20px;
  margin: 20px auto;
  border-radius: ${props => props.theme.borderRadius};
  border-width: 1px;
  border-style: solid;
  max-width: 700px;
  font-size: 0.95rem;
`;

const ErrorText = styled(MessageBase)`
  color: ${props => props.theme.colors.error};
  background-color: ${props => props.theme.colors.errorBg};
  border-color: ${props => props.theme.colors.error};
`;

const MessageText = styled(MessageBase)`
  color: ${props => props.theme.colors.success};
  background-color: ${props => props.theme.colors.successBg};
  border-color: ${props => props.theme.colors.success};
`;

const RequestGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 25px;
  
  @media (max-width: 480px) {
    grid-template-columns: 1fr; // Uma coluna em ecrãs muito pequenos
  }
`;

const RequestCard = styled.div`
  background-color: ${props => props.theme.colors.cardBackground};
  border-radius: 10px;
  box-shadow: ${props => props.theme.boxShadow};
  border: 1px solid ${props => props.theme.colors.cardBorder};
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 15px;
  transition: transform 0.2s ease-out, box-shadow 0.2s ease-out;

  &:hover {
    transform: translateY(-4px);
    box-shadow: 0 8px 20px rgba(0,0,0,0.4);
  }
`;

const CardHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 15px;
  border-bottom: 1px solid ${props => props.theme.colors.cardBorder};

  svg {
    font-size: 1.8rem;
    color: ${props => props.theme.colors.primary};
    flex-shrink: 0;
  }

  h3 {
    margin: 0;
    font-size: 1.3rem;
    color: ${props => props.theme.colors.textMain};
    font-weight: 600;
  }
`;

const DetailItem = styled.p`
  margin: 5px 0;
  font-size: 0.95rem;
  color: ${props => props.theme.colors.textMuted};
  display: flex;
  align-items: center;
  gap: 8px;

  svg {
    color: ${props => props.theme.colors.primary};
    font-size: 1.1em;
    flex-shrink: 0;
  }

  strong {
    font-weight: 500;
    color: ${props => props.theme.colors.textMain};
  }
`;

const NotesArea = styled.div`
  background-color: rgba(0,0,0,0.1);
  padding: 10px 15px;
  border-radius: 6px;
  border-left: 3px solid ${props => props.theme.colors.primary};
  font-size: 0.9rem;
  color: ${props => props.theme.colors.textMuted};
  line-height: 1.5;
  margin-top: 5px;

  p { margin: 0; }
`;

const ActionButtonGroup = styled.div`
  display: flex;
  gap: 10px;
  margin-top: auto; /* Empurra para o final do card */
  padding-top: 15px;
  border-top: 1px solid ${props => props.theme.colors.cardBorder};
`;

const RespondButton = styled.button`
  flex-grow: 1;
  padding: 10px 15px;
  font-size: 0.9rem;
  font-weight: 600;
  border-radius: 6px;
  cursor: pointer;
  border: none;
  transition: background-color 0.2s ease, transform 0.15s ease;
  
  background-color: ${props => props.accept ? props.theme.colors.success : props.theme.colors.error};
  color: ${({ theme }) => theme.colors.textOnError};

  &:hover:not(:disabled) {
    transform: translateY(-2px);
    opacity: 0.9;
  }
  &:disabled {
    background-color: ${props => props.theme.colors.buttonSecondaryBg};
    color: ${props => props.theme.colors.textMuted};
    cursor: not-allowed;
  }
  svg {
    margin-right: 8px;
  }
`;

// Modal components
const ModalOverlay = styled.div`
  position: fixed;
  inset: 0;
  background-color: ${({ theme }) => theme.colors.overlayBg};
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1050;
  padding: 20px;
`;
const ModalContent = styled.div`
  background-color: ${({ theme }) => theme.colors.cardBackground};
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  padding: 28px 24px;
  border-radius: 16px;
  width: 100%;
  max-width: 450px;
  box-shadow: ${({ theme }) => theme.boxShadow};
  position: relative;
  max-height: 90vh;
  overflow-y: auto;
`;
const ModalTitle = styled.h2`
  color: ${({ theme }) => theme.colors.primary};
  margin-top: 0;
  margin-bottom: 20px;
  font-size: 1.35rem;
  text-align: center;
`;
const ModalLabel = styled.label`
  font-size: 0.9rem;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 5px;
  display: block;
`;
const ModalInput = styled.input`
  padding: 10px 12px;
  background-color: ${({ theme }) => theme.colors.inputBg};
  border: 1px solid ${({ theme }) => theme.colors.inputBorder};
  border-radius: 8px;
  color: ${({ theme }) => theme.colors.inputText};
  font-size: 0.95rem;
  width: 100%;
  margin-bottom: 15px;
  &:focus { outline: none; border-color: ${({ theme }) => theme.colors.primary}; }
`;
const ModalActions = styled.div` display: flex; justify-content: flex-end; gap: 10px; margin-top: 25px; `;
const ModalButton = styled.button`
  padding: 10px 18px;
  min-height: 44px;
  border-radius: 8px;
  border: none;
  cursor: pointer;
  font-weight: 600;
  background-color: ${props => props.primary ? props.theme.colors.primary : props.theme.colors.buttonSecondaryBg};
  color: ${props => props.primary ? props.theme.colors.textDark : props.theme.colors.textMain};
  &:hover:not(:disabled) {
    background-color: ${props => props.primary ? props.theme.colors.primaryHover : props.theme.colors.buttonSecondaryHoverBg};
  }
  &:disabled {
    background-color: ${({ theme }) => theme.colors.disabledBg};
    color: ${({ theme }) => theme.colors.disabledText};
    cursor: not-allowed;
  }
`;
const CloseButton = styled.button`
  position: absolute;
  top: 12px;
  right: 14px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 1.8rem;
  cursor: pointer;
  line-height: 1;
  padding: 0;
  &:hover { color: ${({ theme }) => theme.colors.textMain}; }
`;
const ModalErrorText = styled(ErrorText)`margin: 0 0 15px 0; text-align:left; font-size: 0.85rem;`


const StaffManageRequestsPage = () => {
  const { authState } = useAuth();
  const [pendingRequests, setPendingRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [pageSuccessMessage, setPageSuccessMessage] = useState('');
  const [actionLoading, setActionLoading] = useState(null);

  const [showCostModal, setShowCostModal] = useState(false);
  const [costModalData, setCostModalData] = useState({ appointmentId: null, totalCost: '' });
  const [costModalError, setCostModalError] = useState('');
  const [costFormLoading, setCostFormLoading] = useState(false);
  const [showRejectConfirmModal, setShowRejectConfirmModal] = useState(false);
  const [appointmentToReject, setAppointmentToReject] = useState(null);

  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [rescheduleModalData, setRescheduleModalData] = useState({
    appointmentId: null,
    proposedDate: '',
    proposedTime: '',
  });
  const [rescheduleModalError, setRescheduleModalError] = useState('');
  const [rescheduleFormLoading, setRescheduleFormLoading] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({ date: '' });

  const fetchPendingRequests = useCallback(async () => {
    if (authState.token && authState.user) {
      try {
        setLoading(true);
        setPageError('');
        setPageSuccessMessage('');
        
        let filters = { status: 'pendente_aprovacao_staff' };
        if (authState.role !== 'admin') {
          filters.staffId = authState.user.id;
        }

        const data = await getAllAppointments(authState.token, filters);
        const sorted = [...(data || [])].sort((a, b) => {
          const aKey = `${a.date || ''} ${a.time || '00:00:00'} ${String(a.id || 0).padStart(10, '0')}`;
          const bKey = `${b.date || ''} ${b.time || '00:00:00'} ${String(b.id || 0).padStart(10, '0')}`;
          return bKey.localeCompare(aKey);
        });
        setPendingRequests(sorted);

        // Default: hoje; se não houver hoje, recuar para o dia anterior até encontrar (com limite)
        const todayIso = new Date().toISOString().split('T')[0];
        const latestDateWithData = sorted
          .map(r => r.date)
          .filter(Boolean)
          .find(d => d <= todayIso);
        if (latestDateWithData) {
          setFilters(prev => ({ ...prev, date: prev.date || latestDateWithData }));
        }
      } catch (err) {
        setPageError(err.message || 'Não foi possível carregar os pedidos pendentes.');
      } finally {
        setLoading(false);
      }
    }
  }, [authState.token, authState.user, authState.role]);

  useEffect(() => {
    fetchPendingRequests();
  }, [fetchPendingRequests]);

  const filteredRequests = useMemo(() => {
    if (!Array.isArray(pendingRequests)) return [];
    return pendingRequests.filter(r => {
      if (filters.date && r.date !== filters.date) return false;
      return true;
    });
  }, [pendingRequests, filters.date]);

  const handleOpenCostModal = (appointmentId) => {
    setCostModalData({ appointmentId, totalCost: '' });
    setCostModalError('');
    setShowCostModal(true);
  };

  const handleCloseCostModal = () => {
    setShowCostModal(false);
    setCostModalError('');
    setActionLoading(null);
  };

  const handleCostChange = (e) => {
    setCostModalData(prev => ({ ...prev, totalCost: e.target.value }));
  };

  const handleConfirmAcceptRequest = async () => {
    if (!costModalData.appointmentId || !costModalData.totalCost || parseFloat(costModalData.totalCost) <= 0) {
      setCostModalError('Por favor, insira um custo total válido para a consulta.');
      return;
    }
    setCostFormLoading(true);
    setPageError(''); setPageSuccessMessage(''); setCostModalError('');
    
    try {
      await staffRespondToRequest(costModalData.appointmentId, 'accept', authState.token, parseFloat(costModalData.totalCost));
      setPageSuccessMessage('Pedido aceite e agendado! Sinal de pagamento pendente para o cliente.');
      fetchPendingRequests();
      handleCloseCostModal();
    } catch (err) {
      setCostModalError(err.message || 'Falha ao aceitar o pedido. Verifique se há conflitos de horário.');
    } finally {
      setCostFormLoading(false);
    }
  };

  const handleRespondToRequest = (appointmentId, decision) => {
    if (decision === 'accept') {
      handleOpenCostModal(appointmentId);
    } else {
      setAppointmentToReject(appointmentId);
      setShowRejectConfirmModal(true);
    }
  };

  const handleRejectConfirm = async () => {
    if (!appointmentToReject) return;
    setActionLoading(appointmentToReject);
    setPageError('');
    setPageSuccessMessage('');
    setShowRejectConfirmModal(false);
    try {
      await staffRespondToRequest(appointmentToReject, 'reject', authState.token);
      setPageSuccessMessage('Pedido rejeitado com sucesso.');
      setAppointmentToReject(null);
      fetchPendingRequests();
    } catch (err) {
      setPageError(err.message || 'Falha ao rejeitar o pedido.');
      setAppointmentToReject(null);
    } finally {
      setActionLoading(null);
    }
  };

  const handleOpenRescheduleModal = (request) => {
    setRescheduleModalData({
      appointmentId: request.id,
      proposedDate: '',
      proposedTime: '',
    });
    setRescheduleModalError('');
    setShowRescheduleModal(true);
  };

  const handleCloseRescheduleModal = () => {
    setShowRescheduleModal(false);
    setRescheduleModalError('');
    setRescheduleFormLoading(false);
  };

  const handleRescheduleSubmit = async () => {
    const { appointmentId, proposedDate, proposedTime } = rescheduleModalData;
    if (!appointmentId || !proposedDate || !proposedTime) {
      setRescheduleModalError('Indica a nova data e hora.');
      return;
    }
    setRescheduleFormLoading(true);
    setRescheduleModalError('');
    setPageError('');
    setPageSuccessMessage('');
    try {
      await proposeAppointmentReschedule(appointmentId, { proposedDate, proposedTime }, authState.token);
      setPageSuccessMessage('Proposta de reagendamento enviada por email. O cliente deve confirmar pelo link recebido.');
      fetchPendingRequests();
      handleCloseRescheduleModal();
    } catch (err) {
      setRescheduleModalError(err.message || 'Falha ao enviar proposta.');
    } finally {
      setRescheduleFormLoading(false);
    }
  };

  if (loading && !showCostModal) {
    return <PageContainer><LoadingText>A carregar pedidos pendentes...</LoadingText></PageContainer>;
  }

  return (
    <PageContainer>
      <HeaderSection>
        <HeaderBar>
          <BackArrow to="/admin/dashboard" />
          <Title style={{ margin: 0, justifySelf: 'center' }}>Pedidos de Consulta</Title>
          <FilterToggleButton type="button" onClick={() => setShowFilters(v => !v)} title="Filtros" aria-label="Filtros">
            <FaFilter /> Filtros
          </FilterToggleButton>
        </HeaderBar>
      </HeaderSection>

      {pageError && <ErrorText>{pageError}</ErrorText>}
      {pageSuccessMessage && <MessageText>{pageSuccessMessage}</MessageText>}

      {/* Botão de filtros está no header (canto superior direito) */}

      {showFilters && (
        <FiltersContainer>
          <FilterGroup>
            <FilterLabel htmlFor="reqDateFilter">Data</FilterLabel>
            <FilterInput
              id="reqDateFilter"
              type="date"
              value={filters.date}
              onChange={(e) => setFilters(prev => ({ ...prev, date: e.target.value }))}
            />
          </FilterGroup>
          <FilterActions>
            <FilterButton type="button" primary onClick={() => setShowFilters(false)}>
              <FaFilter /> Aplicar
            </FilterButton>
            <FilterButton
              type="button"
              onClick={() => setFilters({ date: '' })}
            >
              <FaTimes /> Limpar
            </FilterButton>
          </FilterActions>
        </FiltersContainer>
      )}

      {filteredRequests.length > 0 ? (
        <RequestGrid>
          {filteredRequests.map(request => (
            <RequestCard key={request.id}>
              <CardHeader>
                <FaUserCircle />
                <h3>
                  {request.client
                    ? `${request.client.firstName} ${request.client.lastName}`
                    : (request.guestName || 'Visitante') + (request.guestEmail ? ' (visitante)' : '')}
                </h3>
              </CardHeader>
              {(request.guestEmail || request.client?.email) && (
                <DetailItem><FaUserCircle /> <strong>Email:</strong> {request.guestEmail || request.client?.email}</DetailItem>
              )}
              {request.guestPhone && (
                <DetailItem><FaUserCircle /> <strong>Telemóvel:</strong> {request.guestPhone}</DetailItem>
              )}
              <DetailItem><FaUserCircle /> <strong>Profissional:</strong> {request.professional?.firstName} {request.professional?.lastName}</DetailItem>
              <DetailItem><FaCalendarDay /> <strong>Data:</strong> {new Date(request.date).toLocaleDateString('pt-PT')} às {request.time.substring(0,5)}</DetailItem>
              <DetailItem><FaClock /> <strong>Duração:</strong> {request.durationMinutes} min</DetailItem>
              {request.notes && (
                <NotesArea>
                  <DetailItem style={{alignItems: 'flex-start'}}>
                    <FaStickyNote style={{marginTop: '3px'}}/> 
                    <div><strong>Notas do Cliente:</strong><br/>{request.notes}</div>
                  </DetailItem>
                </NotesArea>
              )}
              <ActionButtonGroup>
                <RespondButton
                  accept
                  onClick={() => handleRespondToRequest(request.id, 'accept')}
                  disabled={actionLoading === request.id || costFormLoading}
                >
                  <FaCheckCircle /> {actionLoading === request.id && costFormLoading ? 'A processar...' : 'Aceitar'}
                </RespondButton>
                <RespondButton
                  as="button"
                  type="button"
                  onClick={() => handleOpenRescheduleModal(request)}
                  disabled={actionLoading === request.id || costFormLoading}
                  style={{ backgroundColor: 'var(--primary, #d4af37)', color: '#1a1a1a' }}
                >
                  <FaCalendarAlt /> Reagendar
                </RespondButton>
                <RespondButton
                  onClick={() => handleRespondToRequest(request.id, 'reject')}
                  disabled={actionLoading === request.id}
                >
                  <FaTimesCircle /> {actionLoading === request.id && !costFormLoading ? 'A processar...' : 'Rejeitar'}
                </RespondButton>
              </ActionButtonGroup>
            </RequestCard>
          ))}
        </RequestGrid>
      ) : (
        !loading && !pageError && (
          <EmptyState
            title="Não há pedidos de consulta pendentes."
            actionLabel="Ver calendário"
            to="/admin/calendario-geral"
          />
        )
      )}

      {showCostModal && (
        <ModalOverlay onClick={handleCloseCostModal}>
          <ModalContent onClick={(e) => e.stopPropagation()}>
            <CloseButton onClick={handleCloseCostModal}>&times;</CloseButton>
            <ModalTitle>Definir Custo da Consulta</ModalTitle>
            {costModalError && <ModalErrorText>{costModalError}</ModalErrorText>}
            <ModalLabel htmlFor="totalCostInput">Custo Total (EUR)*</ModalLabel>
            <ModalInput
              type="number"
              id="totalCostInput"
              value={costModalData.totalCost}
              onChange={handleCostChange}
              placeholder="Ex: 50.00"
              step="0.01"
              min="0.01"
              required
              autoFocus
            />
            <ModalActions>
              <ModalButton type="button" onClick={handleCloseCostModal} disabled={costFormLoading}>Cancelar</ModalButton>
              <ModalButton primary onClick={handleConfirmAcceptRequest} disabled={costFormLoading}>
                {costFormLoading ? 'Confirmando...' : 'Confirmar e Aceitar'}
              </ModalButton>
            </ModalActions>
          </ModalContent>
        </ModalOverlay>
      )}

      {showRescheduleModal && (
        <ModalOverlay onClick={handleCloseRescheduleModal}>
          <ModalContent onClick={(e) => e.stopPropagation()}>
            <CloseButton onClick={handleCloseRescheduleModal}>&times;</CloseButton>
            <ModalTitle>Propor reagendamento</ModalTitle>
            <p style={{ fontSize: '0.9rem', color: '#b0b0b0', marginBottom: 16 }}>
              O cliente/visitante receberá um email com a nova data e um link para confirmar. Após confirmar, a consulta fica agendada.
            </p>
            {rescheduleModalError && <ModalErrorText>{rescheduleModalError}</ModalErrorText>}
            <ModalLabel htmlFor="rescheduleDate">Nova data *</ModalLabel>
            <ModalInput
              type="date"
              id="rescheduleDate"
              value={rescheduleModalData.proposedDate}
              onChange={(e) => setRescheduleModalData(prev => ({ ...prev, proposedDate: e.target.value }))}
              min={new Date().toISOString().slice(0, 10)}
            />
            <ModalLabel htmlFor="rescheduleTime">Nova hora *</ModalLabel>
            <ModalInput
              type="time"
              id="rescheduleTime"
              value={rescheduleModalData.proposedTime}
              onChange={(e) => setRescheduleModalData(prev => ({ ...prev, proposedTime: e.target.value }))}
            />
            <ModalActions>
              <ModalButton type="button" onClick={handleCloseRescheduleModal} disabled={rescheduleFormLoading}>Cancelar</ModalButton>
              <ModalButton primary onClick={handleRescheduleSubmit} disabled={rescheduleFormLoading}>
                {rescheduleFormLoading ? 'A enviar...' : 'Enviar proposta'}
              </ModalButton>
            </ModalActions>
          </ModalContent>
        </ModalOverlay>
      )}

      <ConfirmationModal
        isOpen={showRejectConfirmModal}
        onClose={() => {
          if (actionLoading === null) {
            setShowRejectConfirmModal(false);
            setAppointmentToReject(null);
          }
        }}
        onConfirm={handleRejectConfirm}
        title="Rejeitar Pedido de Consulta"
        message="Tens a certeza que queres REJEITAR este pedido de consulta?"
        confirmText="Rejeitar"
        cancelText="Cancelar"
        danger={true}
        loading={actionLoading !== null}
      />
    </PageContainer>
  );
};

export default StaffManageRequestsPage;