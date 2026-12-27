import { Emitter } from '../utils/emitter';
import { log } from '../utils/log';

export type PwaState = 'unsupported' | 'installable' | 'installed' | 'ios-manual';

interface PwaEvents {
  state: { state: PwaState };
  update: { ready: boolean };
  offline: { offline: boolean };
}

/**
 * Installability and updates.
 *
 * Chrome/Edge fire `beforeinstallprompt`; Safari has no API, so iOS users get
 * exact Share → Add to Home Screen steps instead of a button that cannot work.
 */
class PwaManager extends Emitter<PwaEvents> {
  private stateValue: PwaState = 'unsupported';
  private registration: ServiceWorkerRegistration | null = null;
  private registrationError: string | null = null;
  private updateReady = false;
  private reloading = false;
  private started = false;

  get state(): PwaState {
    return this.stateValue;
  }

  get canInstall(): boolean {
    return this.stateValue === 'installable';
  }

  get hasUpdate(): boolean {
    return this.updateReady;
  }

  get isStandalone(): boolean {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  }

  get isIOS(): boolean {
    const ua = navigator.userAgent;
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  start(): void {
    if (this.started) return;
    this.started = true;

    if (this.isStandalone) {
      this.setState('installed');
    } else if (this.isIOS) {
      this.setState('ios-manual');
    }

    // The prompt is captured at module load (src/app/installPrompt.ts) because
    // the event can fire before this class starts. Re-use that instead of
    // adding a listener that would miss it.
    void import('./installPrompt').then((mod) => {
      mod.onInstallPromptChange((available) => {
        if (available) {
          this.setState('installable');
          log.info('PWA install prompt available');
        }
      });
    });

    window.addEventListener('appinstalled', () => {
      this.setState('installed');
    });

    window.addEventListener('online', () => this.emit('offline', { offline: false }));
    window.addEventListener('offline', () => this.emit('offline', { offline: true }));

    // The Android shell loads the bundle from its own origin; a service worker
    // there adds nothing and fails to register, which surfaced as an "offline
    // mode is off" warning inside the app.
    void import('./native').then(({ isNativeApp }) => {
      if (isNativeApp()) return;
      this.registerWhenReady();
    });

  }

  private setState(state: PwaState): void {
    if (this.stateValue === state) return;
    this.stateValue = state;
    this.emit('state', { state });
  }

  private registerWhenReady(): void {
    if (document.readyState === 'complete') {
      void this.registerServiceWorker();
    } else {
      window.addEventListener('load', () => void this.registerServiceWorker(), { once: true });
    }
  }

  private async registerServiceWorker(): Promise<void> {
    try {
      const registration = await navigator.serviceWorker.register('./sw.js', {
        scope: './',
        updateViaCache: 'none',
      });
      this.registration = registration;

      const track = (worker: ServiceWorker | null) => {
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            this.updateReady = true;
            this.emit('update', { ready: true });
          }
        });
      };

      if (registration.waiting && navigator.serviceWorker.controller) {
        this.updateReady = true;
        this.emit('update', { ready: true });
      }
      track(registration.installing);
      registration.addEventListener('updatefound', () => track(registration.installing));

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!this.reloading) return;
        window.location.reload();
      });

      // Check for a new build when the tab regains focus.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void registration.update().catch(() => undefined);
      });
    } catch (error) {
      this.registrationError = error instanceof Error ? error.message : String(error);
      log.warn('service worker registration failed', error);
    }
  }

  /**
   * Clear the service worker and every cache, then reload.
   *
   * An installed app that shows a stale or missing icon is almost always reading
   * a cached manifest or icon from a previous build. Nothing short of clearing
   * the caches fixes that.
   */
  async clearCachesAndReload(): Promise<void> {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
    } catch {
      /* ignore */
    }
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    } catch {
      /* ignore */
    }
    window.location.reload();
  }

  /** Why the worker failed to register, if it did. */
  get registrationFailure(): string | null {
    return this.registrationError;
  }

  /**
   * Unregister every worker and register again.
   *
   * A worker that failed to parse (a syntax error in a previous build) stays
   * "broken" in the browser until it is removed — and while it is broken, the
   * install prompt never appears even though "Create shortcut" still works.
   */
  async repairServiceWorker(): Promise<boolean> {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
      this.registrationError = null;
      await this.registerServiceWorker();
      return !this.registrationError;
    } catch (error) {
      this.registrationError = error instanceof Error ? error.message : String(error);
      return false;
    }
  }

  async checkForUpdate(): Promise<boolean> {
    if (!this.registration) return false;
    try {
      await this.registration.update();
      return this.updateReady || !!this.registration.waiting;
    } catch {
      return false;
    }
  }

  async applyUpdate(): Promise<void> {
    const waiting = this.registration?.waiting;
    if (!waiting) {
      window.location.reload();
      return;
    }
    this.reloading = true;
    waiting.postMessage({ type: 'SKIP_WAITING' });
    // Fallback in case controllerchange never fires.
    window.setTimeout(() => window.location.reload(), 1500);
  }

  /**
   * @returns what happened, so the UI can show the right follow-up.
   */
  /** True when the app is installed on this device, even if this is a browser tab. */
  async isInstalledApp(): Promise<boolean> {
    const mod = await import('./installPrompt');
    return mod.detectInstalledApp();
  }

  async install(): Promise<'accepted' | 'dismissed' | 'ios' | 'installed' | 'unavailable'> {
    if (this.stateValue === 'installed') return 'installed';
    // Installed but opened in a tab: the prompt will never fire again, and
    // "not available in this browser" was a lie.
    if (await this.isInstalledApp()) return 'installed';
    if (this.stateValue === 'ios-manual') return 'ios';
    // Always go through the early-captured event: `deferredPrompt` here is only
    // a mirror, and it is empty when the event fired before this class started.
    const mod = await import('./installPrompt');
    const outcome = await mod.promptInstall();
    if (outcome === 'accepted') {
      this.setState('installed');
      return 'accepted';
    }
    if (outcome === 'dismissed') {
      this.setState('installable');
      return 'dismissed';
    }
    return 'unavailable';
  }

  async requestPersistentStorage(): Promise<boolean> {
    try {
      if (!navigator.storage?.persist) return false;
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
}

export const pwa = new PwaManager();
