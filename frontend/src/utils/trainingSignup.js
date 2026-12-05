/** Espelha a regra do servidor: inscrições fecham 3h antes do início. */
export const SIGNUP_CLOSE_MS = 3 * 60 * 60 * 1000;

export const BOOK_CONFIRM_MESSAGE = 'Confirmas a inscrição neste treino?';
export const WAITLIST_CONFIRM_MESSAGE =
  'Este treino está cheio. Se confirmares, ficas na fila de espera e és avisado se abrir uma vaga.';

export function spotsLeft(training) {
  if (!training) return 0;
  const taken = training.participantsCount ?? training.participants?.length ?? 0;
  return (training.capacity || 0) - taken;
}

export function isSignupClosed(training) {
  if (!training) return false;
  if (typeof training.signupsClosed === 'boolean') return training.signupsClosed;
  const date = String(training.date || '').slice(0, 10);
  const time = String(training.time || '').slice(0, 5);
  if (!date || time.length < 4) return false;
  const start = new Date(`${date}T${time.length === 5 ? time : time.slice(0, 5)}:00`);
  if (Number.isNaN(start.getTime())) return false;
  return start.getTime() - Date.now() < SIGNUP_CLOSE_MS;
}
