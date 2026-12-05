// src/pages/admin/AdminDashboardPage.js
import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import styled, { css, useTheme } from 'styled-components';
import { useAuth } from '../context/AuthContext';
import { adminGetTotalPaid } from '../services/paymentService';
import { adminGetCurrentWeekSignups, adminGetTodayTrainingsCount, adminGetTodayTrainingsEnrollmentsCount } from '../services/trainingService'; 
import { adminGetTodayAppointmentsCount } from '../services/appointmentService';
import {
    FaDollarSign, FaUsers, FaCalendarDay,
    FaCalendarAlt, FaUserMd, FaDumbbell, FaCreditCard,
    FaRunning, FaRegCalendarCheck, FaUserPlus, FaCalendarCheck as FaCalendarCheckIcon,
    FaClock, FaClipboardList,
} from 'react-icons/fa';


// --- Styled Components ---
const PageContainer = styled.div`
  background-color: ${({ theme }) => theme.colors.background};
  color: ${({ theme }) => theme.colors.textMain};
  min-height: 100vh;
  padding: 20px 40px;
  font-family: ${({ theme }) => theme.fonts.main};
  position: relative;

  @media (max-width: 1100px) {
    padding: 16px 14px 24px;
  }
`;

const Title = styled.h1`
  font-size: 2.5rem;
  font-weight: 700;
  letter-spacing: -0.03em;
  color: ${({ theme }) => theme.colors.primary};
  margin-bottom: 10px;
  text-align: center;
  padding: 0 8px;
  
  @media (max-width: 1100px) {
    font-size: 1.55rem;
    margin-bottom: 6px;
    text-align: left;
    padding: 0;
  }
`;

const WelcomeMessage = styled.p`
  font-size: 1.1rem;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 30px;
  text-align: center;

  @media (max-width: 1100px) {
    font-size: 0.95rem;
    margin-bottom: 16px;
    text-align: left;
  }
`;

const StaffEmail = styled.span`
  @media (max-width: 1100px) {
    display: none;
  }
`;

const AdminNavGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 12px;
  margin-top: 8px;

  @media (max-width: 1100px) {
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
`;

const ShortcutIcon = styled.span`
  width: 42px;
  height: 42px;
  border-radius: 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: ${({ theme }) => theme.colors.primary}2E;
  color: ${({ theme }) => theme.colors.primary};
  font-size: 1.15rem;
`;

const AdminNavLinkCard = styled(Link)`
  background-color: ${({ theme }) => theme.colors.cardBackground};
  padding: 16px;
  border-radius: 14px;
  text-decoration: none;
  color: ${({ theme }) => theme.colors.textMain};
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  box-shadow: ${({ theme }) => theme.boxShadow};
  transition: transform 0.18s ease, background-color 0.18s ease, border-color 0.18s ease;
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 12px;
  text-align: left;
  min-height: 84px;

  h2 {
    color: ${({ theme }) => theme.colors.textMain};
    margin: 0;
    font-size: 1.02rem;
    font-weight: 650;
  }

  p {
    margin: 3px 0 0;
    color: ${({ theme }) => theme.colors.textMuted};
    font-size: 0.78rem;
    line-height: 1.3;
  }

  &:hover {
    transform: translateY(-2px);
    border-color: ${({ theme }) => theme.colors.primary};
    background-color: ${({ theme }) => theme.colors.cardBackgroundDarker};
  }

  &:active {
    transform: scale(0.985);
  }
`;

const StatsOverviewContainer = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
  margin-bottom: 22px;
  margin-top: 8px;

  @media (max-width: 1100px) {
    display: flex;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    gap: 10px;
    padding-bottom: 4px;
    margin-bottom: 16px;
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }

    & > * {
      flex: 0 0 78%;
      scroll-snap-align: start;
    }
  }
`;

const StatCard = styled.div`
  background-color: ${({ theme }) => theme.colors.cardBackground};
  padding: 20px;
  border-radius: 14px;
  border: 1px solid ${({ theme }) => theme.colors.cardBorder};
  border-left: 5px solid ${({ theme, color }) => color || theme.colors.primary};
  box-shadow: ${({ theme }) => theme.boxShadow};
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
  width: 100%;
  cursor: ${props => props.$clickable ? 'pointer' : 'default'};
  transition: transform 0.2s ease-in-out, background-color 0.2s ease-in-out;

  &:hover {
    ${props => props.$clickable && `
      transform: translateY(-2px);
      background-color: ${props.theme.colors.cardBackgroundDarker};
    `}
  }
`;

const StatTopRow = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-width: 0;
`;

const StatValueArea = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
`;

const StatIcon = styled.div`
  font-size: 2.25rem;
  line-height: 1;
  flex-shrink: 0;
  color: ${({ theme, color }) => color || theme.colors.primary};
`;

const StatValue = styled.p`
  font-size: 2rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textMain};
  margin: 0;
  line-height: 1.15;
`;

const StatInlineHint = styled.span`
  font-size: 0.95rem;
  color: ${({ theme, $error, $muted }) => {
    if ($error) return theme.colors.error;
    if ($muted) return theme.colors.textMuted;
    return theme.colors.primary;
  }};
  font-style: italic;
`;

const StatLabel = styled.p`
  font-size: 0.9rem;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 10px 0 0 0;
  text-transform: uppercase;
  width: 100%;
`;

const StatSubLabel = styled.p`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 6px 0 0 0;
  width: 100%;
  line-height: 1.35;
`;

const MessageBaseStyles = css`
  text-align: center;
  padding: 12px 18px;
  margin: 10px auto;
  border-radius: ${({ theme }) => theme.borderRadius};
  border-width: 1px;
  border-style: solid;
  max-width: 100%;
  font-size: 0.9rem;
  font-weight: 500;
`;

const ErrorText = styled.p`
    ${MessageBaseStyles}
    color: ${({ theme }) => theme.colors.error};
    background-color: ${({ theme }) => theme.colors.errorBg};
    border-color: ${({ theme }) => theme.colors.error};
`;

const ROLES_FULL_ADMIN = ['admin'];

/** Comparação tolerante a maiúsculas / acentos (ex.: Vítor → vitor). */
const normalizeFirstNameKey = (name) =>
  String(name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/**
 * Cartão "Eventos hoje": fisios de consultas vêem marcações; admin e Gonçalo vêem treinos em grupo.
 */
const getTodayEventsCardPath = (user) => {
  const role = user?.role;
  const key = normalizeFirstNameKey(user?.firstName);
  if (role === 'admin') return '/admin/manage-trainings';
  if (key === 'goncalo') return '/admin/manage-trainings';
  if (['ines', 'elsa', 'vitor'].includes(key)) return '/admin/manage-appointments';
  return '/admin/manage-appointments';
};

const AdminDashboardPage = () => {
  const theme = useTheme();
  const { authState } = useAuth();
  const navigate = useNavigate();
  const [totalPaidThisMonth, setTotalPaidThisMonth] = useState(null);
  const [weeklySignups, setWeeklySignups] = useState(null);
  const [todayEventsCount, setTodayEventsCount] = useState({ trainings: null, appointments: null, enrollments: null });
  const [loadingStats, setLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState('');

  const isFullAdmin = ROLES_FULL_ADMIN.includes(authState.user?.role);
  const isGoncalo = normalizeFirstNameKey(authState.user?.firstName) === 'goncalo';
  const seesTrainingStats = isFullAdmin || isGoncalo;

  const fetchDashboardStats = useCallback(async () => {
    if (authState.token) {
      setLoadingStats(true);
      setStatsError('');
      try {
        const today = new Date();
        const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
        const lastDayOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        const formattedStartDate = firstDayOfMonth.toISOString().split('T')[0];
        const formattedEndDate = lastDayOfMonth.toISOString().split('T')[0];

        if (seesTrainingStats) {
          const settled = await Promise.allSettled([
            adminGetTodayTrainingsCount(authState.token),
            adminGetTodayAppointmentsCount(authState.token),
            adminGetTodayTrainingsEnrollmentsCount(authState.token),
            isFullAdmin
              ? adminGetTotalPaid(authState.token, { startDate: formattedStartDate, endDate: formattedEndDate })
              : Promise.resolve(null),
            adminGetCurrentWeekSignups(authState.token),
          ]);
          const valueOf = (result) => (result.status === 'fulfilled' ? result.value : null);
          const todayTrainingsData = valueOf(settled[0]);
          const todayAppointmentsData = valueOf(settled[1]);
          const todayEnrollmentsData = valueOf(settled[2]);
          const totalPaidData = valueOf(settled[3]);
          const weeklySignupsData = valueOf(settled[4]);
          const failed = settled.filter((result) => result.status === 'rejected').length;
          if (totalPaidData) setTotalPaidThisMonth(totalPaidData.totalPaid);
          if (weeklySignupsData) setWeeklySignups(weeklySignupsData.currentWeekSignups);
          setTodayEventsCount({
              trainings: todayTrainingsData?.todayTrainingsCount ?? null,
              appointments: todayAppointmentsData?.todayAppointmentsCount ?? null,
              enrollments: todayEnrollmentsData?.todayEnrollmentsCount ?? null
          });
          if (failed === settled.length) {
            throw new Error('stats');
          }
          if (failed > 0) {
            setStatsError('Algumas estatísticas não carregaram.');
          }
        } else {
          const todayAppointmentsData = await adminGetTodayAppointmentsCount(authState.token);
          setTodayEventsCount({
              trainings: 0,
              appointments: todayAppointmentsData.todayAppointmentsCount,
              enrollments: 0
          });
        }
      } catch (err) {
        console.error("Erro ao buscar estatísticas do dashboard admin:", err);
        setStatsError('Não foi possível carregar todas as estatísticas.');
      } finally {
        setLoadingStats(false);
      }
    }
  }, [authState.token, isFullAdmin, seesTrainingStats]);

  useEffect(() => {
    fetchDashboardStats();
  }, [fetchDashboardStats]);

  const totalTodayEvents = (todayEventsCount.trainings !== null && todayEventsCount.appointments !== null)
    ? todayEventsCount.trainings + todayEventsCount.appointments
    : null;

  const todayEventsTargetPath = getTodayEventsCardPath(authState.user);
  const goTodayEventsTarget = () => navigate(todayEventsTargetPath);

  const shortcuts = [
    { to: '/admin/calendario-geral', icon: FaCalendarAlt, title: 'Calendário', hint: 'Agenda do dia' },
    (isFullAdmin || isGoncalo) && { to: '/admin/manage-trainings', icon: FaDumbbell, title: 'Treinos', hint: 'Inscrições e fila' },
    { to: '/admin/manage-appointments', icon: FaCalendarCheckIcon, title: 'Consultas', hint: 'Marcações' },
    { to: '/admin/appointment-requests', icon: FaRegCalendarCheck, title: 'Pedidos', hint: 'Por aprovar' },
    { to: '/admin/availability-slots', icon: FaClock, title: 'Horários', hint: 'Disponibilidade' },
    { to: '/admin/manage-users', icon: FaUsers, title: 'Clientes', hint: 'Fichas' },
    { to: '/admin/manage-payments', icon: FaCreditCard, title: 'Pagamentos', hint: 'Recebidos' },
    isFullAdmin && { to: '/admin/manage-staff', icon: FaUserMd, title: 'Equipa', hint: 'Acessos' },
    isFullAdmin && { to: '/admin/manage-global-plans', icon: FaClipboardList, title: 'Planos', hint: 'Modelos' },
    isFullAdmin && { to: '/admin/manage-exercises', icon: FaRunning, title: 'Exercícios', hint: 'Biblioteca' },
  ].filter(Boolean);

  return (
    <PageContainer>
      <Title>{isFullAdmin ? 'Administração' : 'Início'}</Title>
      <WelcomeMessage>
        Olá, {authState.user?.firstName || 'equipa'}
        {authState.user?.email ? <StaffEmail> · {authState.user.email}</StaffEmail> : null}
      </WelcomeMessage>

      <StatsOverviewContainer>
        {isFullAdmin && (
          <StatCard
            color={theme.colors.success || '#4CAF50'}
            $clickable
            onClick={() => navigate('/admin/manage-payments', { state: { openCreatePayment: true } })}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate('/admin/manage-payments', { state: { openCreatePayment: true } });
              }
            }}
          >
            <StatTopRow>
              <StatIcon color={theme.colors.success || '#4CAF50'}><FaDollarSign /></StatIcon>
              <StatValueArea>
                {loadingStats && totalPaidThisMonth === null && <StatInlineHint>A carregar…</StatInlineHint>}
                {!loadingStats && statsError && totalPaidThisMonth === null && <StatInlineHint $error>Erro</StatInlineHint>}
                {totalPaidThisMonth !== null && !loadingStats && (
                  <StatValue>{Number(totalPaidThisMonth).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })}</StatValue>
                )}
              </StatValueArea>
            </StatTopRow>
            <StatLabel>Receita Este Mês</StatLabel>
          </StatCard>
        )}

        {seesTrainingStats && (
          <StatCard color="#00A9FF"          >
            <StatTopRow>
              <StatIcon color="#00A9FF"><FaUserPlus /></StatIcon>
              <StatValueArea>
                {loadingStats && weeklySignups === null && <StatInlineHint>A carregar…</StatInlineHint>}
                {!loadingStats && statsError && weeklySignups === null && <StatInlineHint $error>Erro</StatInlineHint>}
                {weeklySignups !== null && !loadingStats && <StatValue>{weeklySignups}</StatValue>}
              </StatValueArea>
            </StatTopRow>
            <StatLabel>Inscrições Esta Semana</StatLabel>
          </StatCard>
        )}

        <StatCard
          color="#FFC107"
          $clickable={true}
          role="button"
          tabIndex={0}
          onClick={goTodayEventsTarget}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              goTodayEventsTarget();
            }
          }}
        >
          <StatTopRow>
            <StatIcon color="#FFC107"><FaCalendarDay /></StatIcon>
            <StatValueArea>
              {loadingStats && totalTodayEvents === null && <StatInlineHint>A carregar…</StatInlineHint>}
              {!loadingStats && statsError && totalTodayEvents === null && <StatInlineHint $error>Erro</StatInlineHint>}
              {totalTodayEvents !== null && !loadingStats && <StatValue>{totalTodayEvents}</StatValue>}
            </StatValueArea>
          </StatTopRow>
          <StatLabel>{seesTrainingStats ? 'Hoje' : 'Consultas hoje'}</StatLabel>
          {totalTodayEvents !== null && !loadingStats && (
            <StatSubLabel>
              {seesTrainingStats
                ? `Treinos ${todayEventsCount.trainings ?? '?'} · Consultas ${todayEventsCount.appointments ?? '?'} · Inscritos ${todayEventsCount.enrollments ?? '?'}`
                : `Consultas ${todayEventsCount.appointments ?? '?'}`}
            </StatSubLabel>
          )}
        </StatCard>
      </StatsOverviewContainer>
      {statsError && !loadingStats && <ErrorText style={{maxWidth: '100%', marginBottom: '20px'}}>{statsError}</ErrorText>}

      <AdminNavGrid>
        {shortcuts.map(({ to, icon: Icon, title, hint }) => (
          <AdminNavLinkCard key={to} to={to}>
            <ShortcutIcon><Icon /></ShortcutIcon>
            <div>
              <h2>{title}</h2>
              <p>{hint}</p>
            </div>
          </AdminNavLinkCard>
        ))}
      </AdminNavGrid>
    </PageContainer>
  );
};

export default AdminDashboardPage;