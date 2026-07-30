/**
 * Deteta se a app corre dentro de Capacitor (Android/iOS).
 * Com androidScheme "https", a origem é https://localhost — não confundir com browser local.
 */
export function isNativeCapacitor() {
  if (typeof window === 'undefined') return false;
  try {
    const cap = window.Capacitor;
    if (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) {
      return true;
    }
    if (cap && typeof cap.getPlatform === 'function' && ['android', 'ios'].includes(cap.getPlatform())) {
      return true;
    }
  } catch (_) {
    /* ignore */
  }
  if (window.location?.protocol === 'capacitor:') return true;
  if (window.location?.protocol === 'ionic:') return true;
  // Capacitor Android com server.androidScheme = "https" → https://localhost (sem porta)
  // Browser CRA local usa http://localhost:3000
  const { protocol, hostname, port } = window.location || {};
  if (protocol === 'https:' && hostname === 'localhost' && (!port || port === '')) {
    return true;
  }
  return false;
}
