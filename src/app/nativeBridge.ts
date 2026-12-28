/**
 * Thin wrapper over the Java bridge installed by MainActivity.
 *
 * A WebView cannot hide the Android navigation bar or lock the orientation from
 * JavaScript, so fullscreen inside the APK needs help from the shell:
 *
 *   window.OmniNative.setImmersive(true)   → hide status + navigation bars
 *   window.OmniNative.lockLandscape(true)  → rotate to landscape
 *
 * Every call is optional: on the website the object does not exist and the
 * functions do nothing.
 */
interface OmniNative {
  setImmersive?: (on: boolean) => void;
  lockLandscape?: (on: boolean) => void;
}

function bridge(): OmniNative | undefined {
  return (window as unknown as { OmniNative?: OmniNative }).OmniNative;
}

/** Hide (or restore) the system bars — this is what makes fullscreen real. */
export function setImmersive(on: boolean): void {
  try {
    bridge()?.setImmersive?.(on);
  } catch {
    /* the shell is older than this build — ignore */
  }
}

/** Rotate to landscape (or back to free rotation). */
export function lockLandscape(on: boolean): void {
  try {
    bridge()?.lockLandscape?.(on);
  } catch {
    /* ignore */
  }
}
