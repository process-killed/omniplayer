/**
 * Early capture of `beforeinstallprompt`.
 *
 * Chrome fires this event early — sometimes before the app has finished booting
 * (this one awaits IndexedDB and the device profile first). If nobody is
 * listening at that moment the event is lost forever, and the install button
 * then does nothing at all. Capturing it at module load, before any await,
 * is the only reliable way.
 */

type PromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let deferred: PromptEvent | null = null;
let installed = false;
const listeners = new Set<(available: boolean) => void>();

const notify = () => listeners.forEach((listener) => listener(deferred !== null));

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event as PromptEvent;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    notify();
  });
}

export function installPromptAvailable(): boolean {
  return deferred !== null;
}

export function alreadyInstalled(): boolean {
  return installed || window.matchMedia('(display-mode: standalone)').matches;
}

interface RelatedApp {
  platform: string;
  id?: string;
  url?: string;
}

/**
 * Is this site already installed as an app on this device?
 *
 * `display-mode` only tells us whether *this tab* is the app window. Someone can
 * install OmniPlay and then open it in a normal tab, where `display-mode` is
 * "browser" — and then `beforeinstallprompt` never fires again, which used to
 * read as "installation is not supported here". That was wrong and confusing.
 */
export async function detectInstalledApp(): Promise<boolean> {
  if (alreadyInstalled()) return true;
  const api = (navigator as unknown as { getInstalledRelatedApps?: () => Promise<RelatedApp[]> })
    .getInstalledRelatedApps;
  if (!api) return false;
  try {
    const apps = await api.call(navigator);
    return apps.some((app) => app.platform === 'webapp');
  } catch {
    return false;
  }
}

export function onInstallPromptChange(listener: (available: boolean) => void): () => void {
  listeners.add(listener);
  listener(deferred !== null);
  return () => listeners.delete(listener);
}

/**
 * Show the browser's install dialog.
 * Returns the outcome, or 'unavailable' when the browser never offered one.
 */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferred) return 'unavailable';
  const event = deferred;
  deferred = null;
  notify();
  try {
    await event.prompt();
    const choice = await event.userChoice;
    return choice?.outcome ?? 'dismissed';
  } catch {
    return 'unavailable';
  }
}
