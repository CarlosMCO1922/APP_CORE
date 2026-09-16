const { format } = require('date-fns');
const { tryCreatePublicPaymentToken } = require('./publicPaymentToken');

function frontendBaseUrl() {
  return (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
}

/**
 * URL de pagamento: link público (visitante) ou /meus-pagamentos (cliente com conta).
 */
function buildPaymentUrl(payment, { guestEmail = null, preferPublic = false } = {}) {
  if (!payment?.id) return null;
  const base = frontendBaseUrl();
  const usePublic = preferPublic || !!guestEmail;
  if (usePublic) {
    const token = tryCreatePublicPaymentToken({
      paymentId: payment.id,
      email: guestEmail || null,
    });
    if (token) return `${base}/pagar?token=${token}`;
  }
  return `${base}/meus-pagamentos?pay=${payment.id}`;
}

function formatMoney(amount) {
  const n = Number(amount);
  if (Number.isNaN(n)) return String(amount ?? '');
  return n.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' });
}

/**
 * Mensagem WhatsApp do sinal (espelha o email: confirmação após pagar 25%).
 */
function buildSignalPaymentWhatsAppBody({
  clientName,
  appointmentDate,
  appointmentTime,
  signalAmount,
  paymentUrl,
  professionalName,
}) {
  const dateStr = format(new Date(appointmentDate), 'dd/MM/yyyy');
  const timeStr = String(appointmentTime || '').substring(0, 5);
  const amountStr = formatMoney(signalAmount);
  const pro = professionalName ? ` com ${professionalName}` : '';
  return (
    `Olá ${clientName || 'Cliente'}! A tua consulta${pro} em ${dateStr} às ${timeStr} foi aceite.\n\n` +
    `Para confirmar a marcação, paga o sinal (25%): ${amountStr}\n` +
    `Pagar aqui: ${paymentUrl}\n\n` +
    `Após o pagamento (cartão ou MB WAY), a consulta fica confirmada automaticamente.`
  );
}

/**
 * Mensagem WhatsApp do restante (75%) — enviada ~30 min após a hora da consulta.
 */
function buildRemainingPaymentWhatsAppBody({
  clientName,
  appointmentDate,
  appointmentTime,
  remainingAmount,
  paymentUrl,
}) {
  const dateStr = format(new Date(appointmentDate), 'dd/MM/yyyy');
  const timeStr = String(appointmentTime || '').substring(0, 5);
  const amountStr = formatMoney(remainingAmount);
  return (
    `Olá ${clientName || 'Cliente'}! Esperamos que a consulta de ${dateStr} às ${timeStr} tenha corrido bem.\n\n` +
    `Falta pagar o restante (75%): ${amountStr}\n` +
    `Pagar aqui: ${paymentUrl}\n\n` +
    `Podes pagar na app (Meus Pagamentos) ou pelo link — cartão ou MB WAY.`
  );
}

module.exports = {
  frontendBaseUrl,
  buildPaymentUrl,
  buildSignalPaymentWhatsAppBody,
  buildRemainingPaymentWhatsAppBody,
  formatMoney,
};
