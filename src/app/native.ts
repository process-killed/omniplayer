/**
 * Are we running inside the Android shell rather than a browser tab?
 *
 * Capacitor injects `window.Capacitor` and serves the app from
 * https://localhost, so several browser-only features (service worker, install
 * prompt, fullscreen API) behave differently — or fail — there.
 */
export function isNativeApp(): boolean {
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
  }).Capacitor;
  if (!cap) return false;
  if (typeof cap.isNativePlatform === 'function') return cap.isNativePlatform();
  if (typeof cap.getPlatform === 'function') return cap.getPlatform() !== 'web';
  return false;
}
