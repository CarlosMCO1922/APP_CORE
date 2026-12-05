// src/services/trainingService.js
import { logger } from '../utils/logger';
import { reportUserActionError } from './logService';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001';

// --- Funções Existentes (Preservadas) ---
// ... (todas as suas funções existentes como getAllTrainings, adminCreateTraining, etc.) ...
// getAllTrainings, adminCreateTraining, getTrainingById, adminUpdateTraining, adminDeleteTraining
// bookTraining, cancelTrainingBooking, adminGetCurrentWeekSignups, adminGetTodayTrainingsCount
// adminBookClientForTrainingService, adminCancelClientBookingService
// adminGetTrainingWaitlistService, adminPromoteClientFromWaitlistService
// createTrainingSeriesService (já adicionada para o admin)
// ... (COLE AQUI AS FUNÇÕES EXISTENTES DO SEU FICHEIRO trainingService.js SE FOREM DIFERENTES DAS QUE ENVIEI ANTERIORMENTE) ...
// Vou repetir as funções de séries para garantir que estão completas e corretas.

export const getAllTrainings = async (token, filters = {}) => {
  if (!token) throw new Error('Token não fornecido para getAllTrainings.');
  try {
    const queryParams = new URLSearchParams();
    if (filters.instructorId && filters.instructorId !== '') queryParams.append('instructorId', filters.instructorId);
    if (filters.dateFrom) queryParams.append('dateFrom', filters.dateFrom);
    if (filters.dateTo) queryParams.append('dateTo', filters.dateTo);
    if (filters.nameSearch && filters.nameSearch.trim() !== '') queryParams.append('nameSearch', filters.nameSearch.trim());

    const queryString = queryParams.toString();
    const fetchURL = queryString ? `${API_URL}/trainings?${queryString}` : `${API_URL}/trainings`;

    logger.log("[trainingService] Fetching trainings from URL:", fetchURL);

    const response = await fetch(fetchURL, {
      headers: { 'Authorization': `Bearer ${token}` },
    });

    const responseText = await response.text();
    if (!response.ok) {
      let errorMessage = `Erro HTTP ${response.status}.`;
      try {
        const errorData = JSON.parse(responseText);
        errorMessage = errorData.message || errorData.errorDetails || errorMessage;
      } catch (e) {
        errorMessage += ` Resposta do servidor não é JSON: ${responseText.substring(0, 200)}...`;
      }
      throw new Error(errorMessage);
    }
    const data = JSON.parse(responseText);
    return data;
  } catch (error) {
    logger.error("Erro em getAllTrainings service:", error);
    throw error;
  }
};

export const adminCreateTraining = async (trainingData, token) => {
  if (!token) throw new Error('Token de administrador não fornecido.');
  try {
    const response = await fetch(`${API_URL}/trainings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify(trainingData),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Erro ao criar treino.');
    return data;
  } catch (error) { logger.error("Erro em adminCreateTraining:", error); throw error; }
};

export const getTrainingById = async (trainingId, token) => {
  if (!token) throw new Error('Token não fornecido para getTrainingById.');
  if (!trainingId) throw new Error('ID do Treino não fornecido.');
  try {
    const response = await fetch(`${API_URL}/trainings/${trainingId}`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Erro ao buscar detalhes do treino.');
    return data;
  } catch (error) { logger.error("Erro em getTrainingById:", error); throw error; }
};

export const adminUpdateTraining = async (trainingId, trainingData, token, updateRecurring = false) => {
  if (!token) throw new Error('Token de administrador não fornecido.');
  if (!trainingId) throw new Error('ID do Treino não fornecido para atualização.');
  try {
    const url = updateRecurring 
      ? `${API_URL}/trainings/${trainingId}?updateRecurring=true`
      : `${API_URL}/trainings/${trainingId}`;
    const response = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify(trainingData),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Erro ao atualizar treino.');
    return data;
  } catch (error) { logger.error("Erro em adminUpdateTraining:", error); throw error; }
};

export const adminDeleteTraining = async (trainingId, token, cancelRecurring = false) => {
  if (!token) throw new Error('Token de administrador não fornecido.');
  if (!trainingId) throw new Error('ID do Treino não fornecido para eliminação.');
  try {
    const url = cancelRecurring 
      ? `${API_URL}/trainings/${trainingId}?cancelRecurring=true`
      : `${API_URL}/trainings/${trainingId}`;
    const response = await fetch(url, { 
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${token}` },
    });
    const data = await response.json(); 
    if (!response.ok) throw new Error(data.message || 'Erro ao eliminar treino.');
    return data;
  } catch (error) { logger.error("Erro em adminDeleteTraining:", error); throw error; }
};

export const checkRecurringTrainings = async (trainingId, token) => {
  if (!token) throw new Error('Token não fornecido.');
  if (!trainingId) throw new Error('ID do Treino não fornecido.');
  try {
    const response = await fetch(`${API_URL}/trainings/${trainingId}/check-recurring`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Erro ao verificar treinos recorrentes.');
    return data;
  } catch (error) {
    logger.error("Erro em checkRecurringTrainings:", error);
    throw error;
  }
};

export const bookTraining = async (trainingId, token) => {
  if (!token) throw new Error('Token de cliente não fornecido.');
  if (!trainingId) throw new Error('ID do Treino não fornecido para inscrição.');
  try {
    const response = await fetch(`${API_URL}/trainings/${trainingId}/book`, { 
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Erro ao inscrever no treino.');
    return data;
  } catch (error) {
    logger.error('Erro em bookTraining:', error);
    reportUserActionError('inscrever_treino', error, () => token, { trainingId });
    throw error;
  }
};

export const cancelTrainingBooking = async (trainingId, token, cancelRecurring = false) => {
  if (!token) throw new Error('Token de cliente não fornecido.');
  if (!trainingId) throw new Error('ID do Treino não fornecido para cancelar inscrição.');
  try {
    const url = cancelRecurring 
      ? `${API_URL}/trainings/${trainingId}/book?cancelRecurring=true`
      : `${API_URL}/trainings/${trainingId}/book`;
    const response = await fetch(url, { 
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${token}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Erro ao cancelar inscrição no treino.');
    return data;
  } catch (error) {
    logger.error('Erro em cancelTrainingBooking:', error);
    reportUserActionError('cancelar_inscrição_treino', error, () => token, { trainingId });
    throw error;
  }
};

export const adminGetCurrentWeekSignups = async (token) => {
  if (!token) throw new Error('Token de administrador não fornecido.');
  try {
    const response = await fetch(`${API_URL}/trainings/stats/current-week-signups`, { 
      headers: { 'Authorization': `Bearer ${token}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Erro ao buscar inscrições da semana.');
    return data;
  } catch (error) { logger.error("Erro em adminGetCurrentWeekSignups:", error); throw error; }
};

export const adminGetTodayTrainingsCount = async (token) => {
  if (!token) throw new Error('Token de administrador não fornecido.');
  try {
    const response = await fetch(`${API_URL}/trainings/stats/today-count`, { 
      headers: { 'Authorization': `Bearer ${token}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Erro ao buscar contagem de treinos de hoje.');
    return data;
  } catch (error) { logger.error("Erro em adminGetTodayTrainingsCount:", error); throw error; }
};

export const adminGetTodayTrainingsEnrollmentsCount = async (token) => {
  if (!token) throw new Error('Token de administrador não fornecido.');
  try {
    const response = await fetch(`${API_URL}/trainings/stats/today-enrollments-count`, { 
      headers: { 'Authorization': `Bearer ${token}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Erro ao buscar contagem de inscrições nos treinos de hoje.');
    return data;
  } catch (error) { logger.error("Erro em adminGetTodayTrainingsEnrollmentsCount:", error); throw error; }
};

export const adminBookClientForTrainingService = async (trainingId, userId, token) => {
  if (!token) throw new Error('Token de administrador não fornecido.');
  if (!trainingId || !userId) throw new Error('ID do Treino e ID do Utilizador são obrigatórios.');
  try {
    const response = await fetch(`${API_URL}/trainings/${trainingId}/admin-book-client`, { 
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ userId: userId }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Erro ao inscrever cliente no treino.');
    return data;
  } catch (error) {
    logger.error("Erro em adminBookClientForTrainingService:", error);
    throw error;
  }
};

export const adminBookClientRecurringService = async (payload, token) => {
  if (!token) throw new Error('Token de administrador não fornecido.');
  if (!payload?.userId || payload.dayOfWeek === undefined || payload.dayOfWeek === '' || !payload.time || !payload.startDate || !payload.endDate) {
    throw new Error('Cliente, dia da semana, hora e datas são obrigatórios.');
  }
  try {
    const response = await fetch(`${API_URL}/trainings/admin-book-recurring`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Erro ao inscrever o cliente de forma recorrente.');
    return data;
  } catch (error) {
    logger.error('Erro em adminBookClientRecurringService:', error);
    throw error;
  }
};

export const adminCancelClientBookingService = async (trainingId, userId, token) => {
  if (!token) throw new Error('Token de administrador não fornecido.');
  if (!trainingId || !userId) throw new Error('ID do Treino e ID do Utilizador são obrigatórios.');
  try {
    const response = await fetch(`${API_URL}/trainings/${trainingId}/admin-cancel-booking/${userId}`, { 
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json', 
        'Authorization': `Bearer ${token}`,
      },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Erro ao cancelar inscrição do cliente no treino.');
    return data; 
  } catch (error) {
    logger.error("Erro em adminCancelClientBookingService:", error);
    throw error;
  }
};

export const adminGetTrainingWaitlistService = async (trainingId, token) => {
  if (!token) throw new Error('Token de administrador não fornecido.');
  if (!trainingId) throw new Error('ID do Treino não fornecido.');
  try {
    const response = await fetch(`${API_URL}/trainings/${trainingId}/waitlist`, { 
      headers: { 'Authorization': `Bearer ${token}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Erro ao buscar lista de espera do treino.');
    return data; 
  } catch (error) {
    logger.error(`Erro em adminGetTrainingWaitlistService para trainingId ${trainingId}:`, error);
    throw error;
  }
};

export const adminPromoteClientFromWaitlistService = async (trainingId, userIdToPromote, token, waitlistEntryId = null) => {
  if (!token) throw new Error('Token de administrador não fornecido.');
  if (!trainingId) throw new Error('ID do Treino não fornecido.');
  if (!userIdToPromote && !waitlistEntryId) throw new Error('ID do Utilizador ou ID da Entrada na Lista de Espera é obrigatório.');

  const body = {};
  if (userIdToPromote) body.userId = userIdToPromote;
  if (waitlistEntryId) body.waitlistEntryId = waitlistEntryId;

  try {
    const response = await fetch(`${API_URL}/trainings/${trainingId}/waitlist/promote`, { 
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Erro ao promover cliente da lista de espera.');
    return data;
  } catch (error) {
    logger.error(`Erro em adminPromoteClientFromWaitlistService para trainingId ${trainingId}:`, error);
    throw error;
  }
};

// --- FUNÇÕES PARA SÉRIES DE TREINOS RECORRENTES ---

/**
 * Admin cria uma nova série de treinos recorrentes.
 */
export const createTrainingSeriesService = async (seriesData, token) => {
  if (!token) throw new Error('Token não fornecido para criar série de treinos.');
  // O backend montou trainingSeriesRoutes em '/training-series'
  const url = `${API_URL}/training-series`; // Ajusta se o teu prefixo global de API for diferente (ex: /api/training-series)

  logger.log('Frontend Service: Criando série de treinos. URL:', url, 'Payload:', seriesData);
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(seriesData),
  });

  // Tratamento de resposta mais robusto
  if (!response.ok) {
    let errorData;
    try {
      errorData = await response.json();
    } catch (e) {
      throw new Error(`Erro HTTP ${response.status} ao criar série. Resposta não é JSON.`);
    }
    throw new Error(errorData.message || `Erro ${response.status} ao criar série de treinos.`);
  }
  return response.json(); 
};


export const getActiveTrainingSeriesForClientService = async (token) => {
  if (!token) throw new Error('Token não fornecido para buscar séries ativas.');
  const url = `${API_URL}/training-series`; 
  logger.log('Frontend Service: Buscando séries ativas para cliente. URL:', url);
  const response = await fetch(url, {
    headers: { 'Authorization': `Bearer ${token}` },
  });
  const responseText = await response.text();
  let data;
  try {
    data = JSON.parse(responseText);
  } catch (e) {
     logger.error("Falha ao parsear JSON de getActiveTrainingSeriesForClientService", e);
     logger.error("Resposta (texto):", responseText);
     throw new Error(`Resposta do servidor para buscar séries (cliente) não é JSON. Status: ${response.status}`);
  }
  if (!response.ok) {
    throw new Error(data.message || 'Erro ao buscar séries de treinos ativas.');
  }
  return data; 
};

export const createSeriesSubscriptionService = async (subscriptionData, token) => {
  if (!token) throw new Error('Token não fornecido para criar subscrição em série.');
  if (!subscriptionData || !subscriptionData.trainingSeriesId || !subscriptionData.clientSubscriptionEndDate) {
    throw new Error('Dados insuficientes para subscrição: trainingSeriesId e clientSubscriptionEndDate são obrigatórios.');
  }
  const url = `${API_URL}/training-series/subscriptions`;

  logger.log('Frontend Service: Criando subscrição em série. URL:', url, 'Payload:', subscriptionData);
  const response = await fetch(url, {
     method: 'POST',
     headers: {
       'Content-Type': 'application/json',
       'Authorization': `Bearer ${token}`
     },
     body: JSON.stringify(subscriptionData),
  });


  if (!response.ok) {
    let errorData;
    const responseText = await response.text();
    try {
      errorData = JSON.parse(responseText);
    } catch(e) {
      logger.error("Resposta do servidor não é JSON:", responseText);
      throw new Error(`Erro HTTP ${response.status} ao subscrever série. Resposta: ${responseText.substring(0, 200)}...`);
    }
    throw new Error(errorData.message || `Erro ${response.status} ao inscrever-se na série de treinos.`);
  }
  return response.json();
};

// --- Inscrições de visitantes em treino experimental (staff aprova) ---

/**
 * Lista inscrições de visitantes em treinos pendentes de aprovação (instrutor do treino ou admin).
 * @param {string} token
 * @returns {Promise<Array>}
 */
export const getGuestSignupsPending = async (token) => {
  if (!token) throw new Error('Token não fornecido.');
  const response = await fetch(`${API_URL}/trainings/guest-signups/pending`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'Erro ao carregar inscrições pendentes.');
  return data;
};

/**
 * Aprovar ou rejeitar inscrição de visitante num treino.
 * @param {number} signupId - ID da TrainingGuestSignup
 * @param {{ decision: 'accept'|'reject' }} payload
 * @param {string} token
 * @returns {Promise<{ message: string, signup: object }>}
 */
export const respondToGuestSignup = async (signupId, payload, token) => {
  if (!token) throw new Error('Token não fornecido.');
  if (!payload?.decision || !['accept', 'reject'].includes(payload.decision)) {
    throw new Error("Decisão inválida. Use 'accept' ou 'reject'.");
  }
  const response = await fetch(`${API_URL}/trainings/guest-signups/${signupId}/respond`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ decision: payload.decision }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'Erro ao processar.');
  return data;
};

/**
 * Propor reagendamento de inscrição em treino (staff). Envia email ao visitante com link para confirmar.
 * @param {number} signupId - ID da TrainingGuestSignup
 * @param {{ proposedTrainingId: number }} payload
 * @param {string} token
 */
export const proposeGuestSignupReschedule = async (signupId, payload, token) => {
  if (!token) throw new Error('Token não fornecido.');
  if (!payload?.proposedTrainingId) throw new Error('ID do treino proposto é obrigatório.');
  const response = await fetch(`${API_URL}/trainings/guest-signups/${signupId}/propose-reschedule`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ proposedTrainingId: payload.proposedTrainingId }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'Erro ao propor reagendamento.');
  return data;
};
