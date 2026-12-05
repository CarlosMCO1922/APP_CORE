// backend/utils/pushService.js
const webpush = require('web-push');

const {
  VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY,
  VAPID_SUBJECT
} = process.env;

const pushConfigured = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);

if (!pushConfigured) {
  console.warn('VAPID keys missing. Push notifications ficam desligadas até VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY existirem.');
} else {
  webpush.setVapidDetails(
    VAPID_SUBJECT || 'mailto:admin@example.com',
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );
}

async function sendPush(subscription, payload) {
  if (!pushConfigured) return;
  const data = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return webpush.sendNotification(subscription, data).catch(err => {
    console.error('Erro ao enviar push:', err && err.body ? err.body : err);
    throw err;
  });
}

module.exports = { sendPush };