/**
 * Métodos de pagamento Stripe para PaymentIntents (EUR / Portugal).
 *
 * - card: sempre
 * - mb_way: ativo por defeito (desligar com STRIPE_ENABLE_MB_WAY=false)
 * - multibanco: só com STRIPE_ENABLE_MULTIBANCO=true
 */
function envFlagEnabled(name, defaultEnabled = false) {
  const raw = process.env[name];
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return defaultEnabled;
  }
  return ['1', 'true', 'yes', 'on'].includes(String(raw).trim().toLowerCase());
}

function getStripePaymentMethodTypes() {
  const types = ['card'];

  if (envFlagEnabled('STRIPE_ENABLE_MB_WAY', true)) {
    types.push('mb_way');
  }

  if (envFlagEnabled('STRIPE_ENABLE_MULTIBANCO', false)) {
    types.push('multibanco');
  }

  return types;
}

module.exports = {
  getStripePaymentMethodTypes,
  envFlagEnabled,
};
