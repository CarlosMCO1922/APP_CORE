import React, { useState, useCallback, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import styled from 'styled-components';
import { useAuth } from '../context/AuthContext';
import { getAllTrainings, bookTraining } from '../services/trainingService';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';

import moment from 'moment';
import 'moment/locale/pt';
import { 
    FaUserMd, 
    FaDumbbell, 
    FaChevronDown, 
    FaRegCalendarCheck, 
    FaUsers, 
    FaClock, 
    FaUserTie,
    FaUserPlus,
    FaHourglassHalf,
    FaLock,
    FaArrowRight
} from 'react-icons/fa';
import BackArrow from '../components/BackArrow';
import ConfirmationModal from '../components/Common/ConfirmationModal';
import { spotsLeft, isSignupClosed, BOOK_CONFIRM_MESSAGE, WAITLIST_CONFIRM_MESSAGE } from '../utils/trainingSignup';

const serviceData = [
  {
    category: 'Personal Training',
    services: [
      { id: 'pt_individual_60', name: 'Pedir Sessão de PT Individual', type: 'training_request', details: '60 min • A combinar' },
      { id: 'pt_grupo', name: 'Inscrever em Treino de Grupo', type: 'training_group', details: 'Aulas pré-agendadas' },
    ]
  },
  {
    category: 'Fisioterapia Avançada',
    services: [
      { id: 'fisio_avaliacao', name: 'Avaliação + Consulta (1ª)', type: 'appointment', details: '60 min • 30,00€' },
      { id: 'fisio_consulta', name: 'Consulta', type: 'appointment', details: '60 min • 25,00€' },
    ]
  }
];

const PageContainer = styled.div`
  max-width: 800px;
  margin: 20px auto;
  padding: 20px clamp(15px, 4vw, 40px);
  font-family: ${({ theme }) => theme.fonts.main};
  color: ${({ theme }) => theme.colors.textMain};
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  gap: 15px;
  margin-bottom: 30px;
`;


const Title = styled.h1`
  font-size: clamp(1.8rem, 4vw, 2.2rem);
  color: ${({ theme }) => theme.colors.textMain};
  margin: 0;
`;

const ViewContainer = styled.div`
  position: relative;
  width: 100%;
`;

const AnimatedView = styled.div`
  width: 100%;
  top: 0;
  left: 0;
  transition: transform 0.5s ease-in-out, opacity 0.5s ease-in-out;
  opacity: ${props => (props.active ? 1 : 0)};
  display: ${props => (props.active ? "block" : "none")};
  transform: translateX(${props => (props.active ? '0%' : (props.direction === 'right' ? '100%' : '-100%'))});
  pointer-events: ${props => (props.active ? 'auto' : 'none')}; // Permite clicar apenas na vista ativa
`;

const AccordionContainer = styled.div`
  display: flex; flex-direction: column; gap: 15px;
`;

const CategoryHeader = styled.button`
  background-color: ${({ theme }) => theme.colors.cardBackground};
  color: ${({ theme }) => theme.colors.primary}; 
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  border-radius: 8px; 
  padding: 18px 20px; 
  width: 100%; 
  text-align: left;
  font-size: 1.2rem; 
  font-weight: 600; 
  cursor: pointer; 
  display: flex;
  justify-content: space-between; 
  align-items: center; 
  transition: border-color 0.2s;

  &:hover { 
    border-color: ${({ theme }) => theme.colors.primary}; 
  }

  svg { 
    transition: transform 0.3s ease; 
    transform: ${props => (props.isOpen ? 'rotate(180deg)' : 'rotate(0deg)')}; 
  }
`;

const ServiceList = styled.div`
  background-color: ${({ theme }) => theme.colors.background}; 
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  border-top: none; 
  border-radius: 0 0 8px 8px; 
  margin-top: -8px;
  overflow: hidden; 
  max-height: ${props => (props.isOpen ? '1000px' : '0')};
  transition: all 0.4s ease-in-out; 
  padding: ${props => (props.isOpen ? '10px' : '0 10px')};
`;

const ServiceItem = styled.div`
  padding: 14px; 
  display: flex; 
  align-items: center; 
  gap: 12px;
  justify-content: space-between;
  border-bottom: 1px solid ${({ theme }) => theme.colors.cardBorder}; 
  cursor: pointer;
  min-height: 72px;
  background: ${({ theme, $selected }) => ($selected ? `${theme.colors.primary}18` : 'transparent')};
  &:last-child { 
    border-bottom: none; 
  }
  &:active { 
    background-color: ${({ theme }) => theme.colors.cardBackground}; 
  }
  .service-icon {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    background: ${({ theme }) => theme.colors.primary}22;
    color: ${({ theme }) => theme.colors.primary};
  }
  .service-text { flex: 1; min-width: 0; }
  .service-text h4 { 
    margin: 0 0 4px 0; 
    font-size: 1rem; 
  }

  .service-text p { 
    margin: 0; 
    font-size: 0.85rem; 
    color: ${({ theme }) => theme.colors.textMuted}; }
`;

const RadioInput = styled.input`
  accent-color: ${({ theme }) => theme.colors.primary}; width: 18px; height: 18px; cursor: pointer;
`;

const ContinueButton = styled.button`
  background-color: ${({ theme }) => theme.colors.primary}; color: ${({ theme }) => theme.colors.textDark};
  padding: 14px 25px; border-radius: 12px; width: 100%; font-size: 1.05rem;
  font-weight: 700; border: none; cursor: pointer; margin-top: 22px;
  min-height: 52px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  transition: transform 0.15s ease, filter 0.15s ease;
  &:disabled { background-color: ${({ theme }) => theme.colors.disabledBg}; cursor: not-allowed; color: ${({ theme }) => theme.colors.disabledText}; }
  &:not(:disabled):active { transform: scale(0.985); }

  @media (max-width: 1100px) {
    position: sticky;
    bottom: 12px;
  }
`;

const CalendarWrapper = styled.div`
  display: flex;
  justify-content: center;
  width: 100%;
  
  .react-calendar {
    width: 100%;
    max-width: 400px;
    min-width: 280px;
    background: ${({ theme }) => theme.colors.cardBackground};
    border: 1px solid ${({ theme }) => theme.colors.background};
    border-radius: 8px;
    padding: 10px;
    font-family: ${({ theme }) => theme.fonts.main};
    
    /* Garantir box-sizing correto */
    *, *::before, *::after {
      box-sizing: border-box;
    }
    
    /* FORÇAR ESTRUTURA DE TABELA FIXA - CRÍTICO PARA ALINHAMENTO */
    .react-calendar__month-view {
      width: 100%;
      display: block;
    }
    
    /* Cabeçalho dos dias da semana - SEMPRE 7 colunas fixas */
    .react-calendar__month-view__weekdays {
      display: table !important;
      width: 100% !important;
      table-layout: fixed !important;
      margin-bottom: 8px;
      
      .react-calendar__month-view__weekdays__weekday {
        display: table-cell !important;
        text-align: center !important;
        padding: 8px 2px !important;
        font-weight: 600;
        font-size: 0.75rem;
        color: ${({ theme }) => theme.colors.primary};
        width: calc(100% / 7) !important;
        min-width: 0 !important;
        overflow: hidden;
        
        abbr {
          text-decoration: none;
          cursor: default;
        }
      }
    }
    
    /* Grid dos dias - SEMPRE 7 colunas fixas - CRÍTICO */
    .react-calendar__month-view__days {
      display: table !important;
      width: 100% !important;
      table-layout: fixed !important;
      border-collapse: separate;
      border-spacing: 2px;
      
      .react-calendar__tile {
        display: table-cell !important;
        width: calc(100% / 7) !important;
        min-width: 0 !important;
        aspect-ratio: 1;
        min-height: 36px;
        padding: 0 !important;
        margin: 0 !important;
        border-radius: 4px;
        transition: background-color 0.2s;
        text-align: center;
        vertical-align: middle;
        position: relative;
        
        /* REMOVER TODAS AS CORES PADRÃO - FORÇAR LARANJA POR PADRÃO */
        color: ${({ theme }) => theme.colors.primary} !important;
        background-color: transparent !important;
        
        /* Dias passados - cinza */
        &.past-day {
          color: ${({ theme }) => theme.colors.textMuted} !important;
          opacity: 0.6;
        }
        
        /* Remover cor vermelha dos fins de semana - FORÇAR LARANJA */
        &--weekend {
          color: ${({ theme }) => theme.colors.primary} !important;
        }
        
        /* Remover qualquer cor branca */
        abbr, time, span {
          color: inherit !important;
        }
        
        &:hover:not(&--disabled):not(&--active) {
          background-color: ${({ theme }) => theme.colors.buttonSecondaryBg} !important;
        }
        
        &--active {
          background-color: ${({ theme }) => theme.colors.primary} !important;
          color: ${({ theme }) => theme.colors.textDark} !important;
          font-weight: 700;
          
          abbr, time, span {
            color: ${({ theme }) => theme.colors.textDark} !important;
          }
        }
        
        &--now {
          background-color: ${({ theme }) => theme.colors.primary}30 !important;
          color: ${({ theme }) => theme.colors.primary} !important;
        }
        
        &--neighboringMonth {
          opacity: 0.3;
          color: ${({ theme }) => theme.colors.textMuted} !important;
        }
        
        &--disabled {
          opacity: 0.3;
          cursor: not-allowed;
          color: ${({ theme }) => theme.colors.textMuted} !important;
        }
      }
    }
    
    .react-calendar__navigation {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 16px;
      
      button {
        background-color: transparent !important;
        border: none;
        color: ${({ theme }) => theme.colors.primary} !important;
        font-size: 1rem;
        padding: 8px 12px;
        cursor: pointer;
        border-radius: 4px;
        transition: background-color 0.2s;
        
        &:hover,
        &:focus,
        &:active {
          background-color: ${({ theme }) => theme.colors.buttonSecondaryBg} !important;
          color: ${({ theme }) => theme.colors.primary} !important;
          outline: none;
        }
        
        &:disabled {
          opacity: 0.3;
          cursor: not-allowed;
          background: transparent !important;
        }
      }
      
      .react-calendar__navigation__label {
        font-weight: 700;
        font-size: 1.1rem;
        pointer-events: none;
      }
    }
    
    /* Media query para resoluções muito pequenas */
    @media (max-width: 400px) {
      padding: 8px;
      
      .react-calendar__month-view__weekdays__weekday {
        font-size: 0.65rem;
        padding: 6px 1px !important;
      }
      
      .react-calendar__month-view__days .react-calendar__tile {
        min-height: 32px;
        font-size: 0.75rem;
      }
    }
  }
`;

const DetailsHeader = styled.h3`
  font-size: 1.2rem;
  color: ${({ theme }) => theme.colors.primary};
  text-align: center;
  margin-bottom: 20px;
`;

const TrainingAccordion = styled.div`
  display: flex;          
  flex-direction: column; 
  gap: 10px;
  max-width: 450px;       
  margin: 0 auto;
  max-height: 70vh;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 5px;
  
  /* Estilização da scrollbar */
  &::-webkit-scrollbar {
    width: 6px;
  }
  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.colors.background};
    border-radius: 3px;
  }
  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.primary};
    border-radius: 3px;
    &:hover {
      background: ${({ theme }) => theme.colors.primaryHover};
    }
  }
`;

const TrainingHeader = styled.button`
  background-color: ${({ theme, isOpen }) => (isOpen ? theme.colors.primary : theme.colors.cardBackground)};
  color: ${({ theme, isOpen }) => (isOpen ? theme.colors.textDark : theme.colors.textMain)};
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  border-radius: ${props => (props.isOpen ? '8px 8px 0 0' : '8px')};
  padding: 12px;
  width: 100%;
  font-size: 1.2rem; 
  font-weight: 700;
  cursor: pointer;
  display: flex;
  justify-content: space-between; 
  align-items: center;
  transition: all 0.3s ease;
  position: relative;
  z-index: 2;
  
  &:hover {
    border-color: ${({ theme }) => theme.colors.primary};
  }
  svg {
    font-size: 0.9em; /* Torna a seta mais pequena em relação ao texto */
    transition: transform 0.3s ease;
    transform: ${props => (props.isOpen ? 'rotate(180deg)' : 'rotate(0deg)')};
  }
`;

const TrainingDetails = styled.div`
  background-color: ${({ theme }) => theme.colors.backgroundSelect};
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  border-top: none;
  border-radius: 0 0 8px 8px;
  margin-top: -1px;
  overflow: hidden;
  max-height: ${props => (props.isOpen ? '300px' : '0')};
  transition: max-height 0.4s ease-in-out, padding 0.4s ease-in-out;
  padding: ${props => (props.isOpen ? '15px' : '0 15px')};
  display: flex;
  justify-content: space-between;
  align-items: center;

  .info p {
    margin: 4px 0;
    font-size: 0.9rem;
    color: ${({ theme }) => theme.colors.textMuted};
    display: flex;
    align-items: center;
    gap: 6px;
  }
`;

const BookButton = styled.button`
  background-color: ${({ theme, $waitlist }) => ($waitlist ? theme.colors.warning : theme.colors.primary)};
  color: ${({ theme }) => theme.colors.textDark};
  padding: 10px 18px;
  border-radius: 6px;
  border: none;
  cursor: pointer;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  transition: background-color 0.2s, transform 0.15s ease;
  &:hover:not(:disabled) { transform: translateY(-1px); filter: brightness(1.05); }
  &:disabled { background-color: ${({ theme }) => theme.colors.disabledBg}; color: ${({ theme }) => theme.colors.disabledText}; cursor: not-allowed; transform: none; }
`;

const LoadingText = styled.p`text-align: center; font-size: 1rem; color: ${({ theme }) => theme.colors.primary};`;

const NoSlotsText = styled.p`text-align: center; color: ${({ theme }) => theme.colors.textMuted}; padding: 20px 0;`;

const BookingServiceSelectionPage = () => {
  const navigate = useNavigate();
  const { authState } = useAuth();
  
  // --- ESTADO PRINCIPAL ---
  const [currentView, setCurrentView] = useState('selection'); // 'selection', 'calendar', 'details'
  const [viewDirection, setViewDirection] = useState('right');

  // Estado da vista 'selection'
  const [openCategory, setOpenCategory] = useState(serviceData[0].category);
  const [selectedService, setSelectedService] = useState(null);
  
  // Estado das vistas 'calendar' e 'details'
  const [allTrainings, setAllTrainings] = useState([]);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [bookingLoading, setBookingLoading] = useState(null);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [expandedTrainingId, setExpandedTrainingId] = useState(null);
  const [showBookConfirmModal, setShowBookConfirmModal] = useState(false);
  const [trainingToBook, setTrainingToBook] = useState(null);
  const [bookConfirmWaitlist, setBookConfirmWaitlist] = useState(false);


  // --- FUNÇÕES ---

  // Função para buscar os treinos (copiada e adaptada)
  const fetchTrainings = useCallback(async () => {
    if (!authState.token) return;
    setLoading(true);
    try {
      const trainingsData = await getAllTrainings(authState.token);
      setAllTrainings(trainingsData || []);
    } catch (err) {
      setError("Não foi possível carregar os treinos de grupo.");
    } finally {
      setLoading(false);
    }
  }, [authState.token]);

  // Função para tratar da seleção de serviço
  const handleSelectService = (service) => {
    setSelectedService(service);
  };
  
  // Função do botão "Continuar" - AGORA MUDA A VISTA
  const handleContinue = () => {
    if (!selectedService) return;

    switch (selectedService.type) {
      case 'training_group':
        fetchTrainings(); // Busca os treinos
        setViewDirection('right');
        setCurrentView('calendar'); // Muda para a vista do calendário
        break;
      // ... (outros cases permanecem iguais)
      case 'appointment': navigate(`/agendar?serviceId=${selectedService.id}&type=appointment`); break;
      case 'training_request': navigate('/pedir-pt-individual'); break;
      default: console.error("Tipo de serviço desconhecido:", selectedService.type);
    }
  };

  // Função para quando se clica num dia do calendário
  const handleDateSelect = (date) => {
    setSelectedDate(date);
    setViewDirection('right');
    setCurrentView('details'); // Muda para a vista de detalhes do dia
  };
  
  // Função para voltar para trás
  const handleBack = () => {
    setViewDirection('left');
    if (currentView === 'details') {
      setCurrentView('calendar');
    } else if (currentView === 'calendar') {
      setCurrentView('selection');
    } else {
      navigate(-1); // Usar navigate(-1) em vez de ir para dashboard
    }
  };

  // Função para expandir/recolher os detalhes de um treino
  const handleToggleExpand = (trainingId) => {
    setExpandedTrainingId(prevId => (prevId === trainingId ? null : trainingId));
  };
  
  const handleBookTraining = (training) => {
    setTrainingToBook(training.id);
    setBookConfirmWaitlist(spotsLeft(training) <= 0);
    setShowBookConfirmModal(true);
  };

  const handleBookTrainingConfirm = async () => {
    if (!trainingToBook) return;
    setBookingLoading(trainingToBook);
    setError(''); 
    setSuccessMessage('');
    setShowBookConfirmModal(false);
    try {
      const response = await bookTraining(trainingToBook, authState.token);
      setSuccessMessage(response.message || "Inscrição realizada com sucesso!");
      setTrainingToBook(null);
      fetchTrainings();
    } catch (err) {
      setError(err.message || "Erro ao realizar inscrição.");
      setTrainingToBook(null);
    } finally {
      setBookingLoading(null);
    }
  };

  // Lógica para filtrar treinos e remover duplicados
  const trainingsForSelectedDay = allTrainings
    .filter(training =>
      moment(training.date).isSame(selectedDate, 'day') && new Date(training.date) >= new Date().setHours(0,0,0,0)
    )
    .reduce((acc, training) => {
      // Verificar se já existe um treino com o mesmo horário
      const existing = acc.find(t => t.time === training.time);
      if (!existing) {
        acc.push(training);
      }
      return acc;
    }, [])
    .sort((a, b) => {
      // Ordenar por horário
      const timeA = a.time.split(':').map(Number);
      const timeB = b.time.split(':').map(Number);
      return timeA[0] * 60 + timeA[1] - (timeB[0] * 60 + timeB[1]);
    });

  // Lógica para o título dinâmico
  const getTitle = () => {
    switch(currentView) {
      case 'calendar': return 'Escolha o dia';
      case 'details': return 'Escolha o horário';
      default: return 'Escolher serviço';
    }
  };

  return (
    <PageContainer>
      <Header>
        <BackArrow onClick={handleBack} />
        <Title>{getTitle()}</Title>
      </Header> 
      
      {error && <p style={{color: 'red', textAlign: 'center'}}>{error}</p>}
      {successMessage && <p style={{color: 'green', textAlign: 'center'}}>{successMessage}</p>}

      <ViewContainer>
        {/* VISTA 1: SELEÇÃO DE SERVIÇO */}
        <AnimatedView active={currentView === 'selection'} direction={viewDirection}>
          <AccordionContainer>
            {serviceData.filter(cat => cat.services.length > 0).map(category => (
              <div key={category.category}>
                <CategoryHeader
                  isOpen={openCategory === category.category}
                  onClick={() => setOpenCategory(openCategory === category.category ? null : category.category)}
                >
                  {category.category} <FaChevronDown />
                </CategoryHeader>
                <ServiceList isOpen={openCategory === category.category}>
                  {category.services.map(service => {
                    const ServiceIcon = service.type === 'appointment' ? FaUserMd : service.type === 'training_group' ? FaUsers : FaDumbbell;
                    const selected = selectedService?.id === service.id;
                    return (
                    <ServiceItem key={service.id} $selected={selected} onClick={() => handleSelectService(service)}>
                      <span className="service-icon"><ServiceIcon /></span>
                      <div className='service-text'>
                        <h4>{service.name}</h4>
                        <p>{service.details}</p>
                      </div>
                      <RadioInput
                        type="radio" name="serviceSelection" value={service.id}
                        checked={selected}
                        onChange={() => handleSelectService(service)}
                      />
                    </ServiceItem>
                    );
                  })}
                </ServiceList>
              </div>
            ))}
          </AccordionContainer>
          <ContinueButton onClick={handleContinue} disabled={!selectedService}>
            Continuar <FaArrowRight />
          </ContinueButton>
        </AnimatedView>

        {/* VISTA 2: CALENDÁRIO */}
        <AnimatedView active={currentView === 'calendar'} direction={viewDirection}>
          {loading ? <LoadingText>A carregar calendário...</LoadingText> : (
            <CalendarWrapper>
              <Calendar
                onChange={handleDateSelect}
                value={selectedDate}
                locale="pt-BR"
                minDate={new Date()}
                tileClassName={({ date, view }) => {
                  if (view !== 'month') return null;
                  
                  const today = new Date();
                  today.setHours(0, 0, 0, 0);
                  const dateToCheck = new Date(date);
                  dateToCheck.setHours(0, 0, 0, 0);
                  
                  const classes = [];
                  
                  // Adicionar classe para dias passados
                  if (dateToCheck < today) {
                    classes.push('past-day');
                  }
                  
                  // Adicionar classe se tiver treino
                  if (allTrainings.some(t => moment(t.date).isSame(date, 'day'))) {
                    classes.push('day-with-training');
                  }
                  
                  return classes.length > 0 ? classes.join(' ') : null;
                }}
              />
            </CalendarWrapper>
          )}
        </AnimatedView>

        {/* VISTA 3: DETALHES DO DIA */}
        <AnimatedView active={currentView === 'details'} direction={viewDirection}>
          <DetailsHeader>{moment(selectedDate).format('dddd, D [de] MMMM')}</DetailsHeader>
          {loading ? <LoadingText>A carregar aulas...</LoadingText> : (
            trainingsForSelectedDay.length > 0 ? (
              <TrainingAccordion>
                {trainingsForSelectedDay.map(training => {
                  const spotsAvailable = spotsLeft(training);
                  const closed = isSignupClosed(training);
                  const full = spotsAvailable <= 0;
                  const isExpanded = expandedTrainingId === training.id;
                  return (
                    <div key={training.id}>
                      <TrainingHeader isOpen={isExpanded} onClick={() => handleToggleExpand(training.id)}>
                        <span>{training.time.substring(0,5)}</span>
                        <FaChevronDown />
                      </TrainingHeader>
                      <TrainingDetails isOpen={isExpanded}>
                        <div className="info">
                          <p><FaUserTie /> {training.instructor?.firstName} {training.instructor?.lastName}</p>
                          <p><FaUsers /> {Math.max(spotsAvailable, 0)} de {training.capacity} vagas{full && !closed ? ' · fila de espera' : ''}</p>
                        </div>
                        <BookButton
                          $waitlist={full && !closed}
                          onClick={() => handleBookTraining(training)}
                          disabled={closed || bookingLoading === training.id}
                        >
                          {bookingLoading === training.id
                            ? 'A inscrever...'
                            : closed
                              ? <><FaLock /> Encerrado</>
                              : full
                                ? <><FaHourglassHalf /> Fila de espera</>
                                : <><FaUserPlus /> Inscrever</>}
                        </BookButton>
                      </TrainingDetails>
                    </div>
                  )
                })}
              </TrainingAccordion>
            ) : <NoSlotsText>Não há treinos de grupo agendados para este dia.</NoSlotsText>
          )}
        </AnimatedView>
      </ViewContainer>

      <ConfirmationModal
        isOpen={showBookConfirmModal}
        onClose={() => {
          if (bookingLoading === null) {
            setShowBookConfirmModal(false);
            setTrainingToBook(null);
          }
        }}
        onConfirm={handleBookTrainingConfirm}
        title={bookConfirmWaitlist ? 'Fila de espera' : 'Inscrever no Treino'}
        message={bookConfirmWaitlist ? WAITLIST_CONFIRM_MESSAGE : BOOK_CONFIRM_MESSAGE}
        confirmText="Confirmar"
        cancelText="Cancelar"
        danger={false}
        loading={bookingLoading !== null}
      />
    </PageContainer>
  );
};

export default BookingServiceSelectionPage;