// Side-effect import: captures `beforeinstallprompt` before any await below.
import './app/installPrompt';
import './styles/main.css';
import './styles/themes.css';
import './styles/player.css';
import './styles/mobile.css';

import { App } from './app/app';
import { library } from './storage/library';
import { audioProcessor } from './audio/audioProcessor';
import { toast } from './ui/dom';
import { store } from './app/store';
import { log, setLogLevel } from './utils/log';

/**
 * `https://player.example/?src=<link>` is the "paste the direct link after the
 * site URL" form. Rewrite it into the embed route before the app boots.
 */
function applyEmbedQuery(): void {
  const params = new URLSearchParams(window.location.search);
  const src = params.get('src') ?? params.get('url') ?? params.get('file');
  if (!src || window.location.hash.startsWith('#/embed')) return;
  const forwarded = new URLSearchParams(params);
  forwarded.set('src', src);
  window.history.replaceState(null, '', `${window.location.pathname}#/embed?${forwarded.toString()}`);
}

/** Public developer surface: `OmniPlay.mount(...)` and helpers. */
function exposeApi(): void {
  void import('./app/embedApi').then((api) => {
    (window as unknown as { OmniPlay: unknown }).OmniPlay = {
      version: '1.24.0',
      protocolVersion: api.PROTOCOL_VERSION,
      mount: api.mount,
      buildEmbedSrc: api.buildEmbedSrc,
    };
    void import('./app/webComponent').then((mod) => mod.defineOmniPlay());
  });
}

/** Apply the detected device profile to the document (CSS + budgets). */
async function applyDeviceProfile(): Promise<void> {
  const { deviceReport, applyProfileToDocument } = await import('./core/deviceProfile');
  const stored = (() => {
    try {
      return JSON.parse(localStorage.getItem('omniplay:settings:v1') ?? '{}').deviceProfile ?? 'auto';
    } catch {
      return 'auto';
    }
  })();
  const detected = deviceReport().profile;
  applyProfileToDocument(stored === 'auto' ? detected : stored);
}

async function bootstrap(): Promise<void> {
  exposeApi();
  void applyDeviceProfile();
  applyEmbedQuery();
  const mount = document.getElementById('app');
  if (!mount) throw new Error('Missing #app mount point');

  // Load local library before the first paint so counts are correct.
  await library.init().catch(() => undefined);

  setLogLevel(store.settings.logLevel);
  store.on('settings', ({ changed }) => {
    if (changed.includes('logLevel')) setLogLevel(store.settings.logLevel);
  });

  const app = new App(mount);

  // iOS unlocks Web Audio only from a gesture; do it on the first interaction.
  const unlock = () => {
    void audioProcessor.resume();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });

  // Files can arrive from outside: the OS "open with", the Android share sheet,
  // or a drag onto the window. All three land in the same file path.
  const intake = await import('./app/intake');
  intake.installLaunchQueue(app.session, app.router);
  intake.installDropZone(app.session, app.router);
  if (new URLSearchParams(window.location.search).has('shared')) {
    window.history.replaceState(null, '', window.location.pathname + window.location.hash);
    void intake.consumeSharedFiles(app.session, app.router);
  }

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason as { message?: string } | undefined;
    log.error('unhandled rejection', event.reason);
    if (store.settings.logLevel === 'debug') toast(reason?.message ?? 'Unexpected error', 'err');
  });

  window.addEventListener('error', (event) => {
    if (event.message?.includes('ResizeObserver')) return;
    log.error('window error', event.error ?? event.message);
  });

  // A worker that failed to register blocks installation silently. Say it out
  // loud once, instead of leaving a dead Install button.
  void import('./app/pwa').then(async ({ pwa }) => {
    await new Promise((resolve) => window.setTimeout(resolve, 2500));
    const { isNativeApp } = await import('./app/native');
    // The APK ships its own assets; there is no worker to register.
    if (isNativeApp()) return;
    if (!pwa.registrationFailure) return;
    const { toast } = await import('./ui/dom');
    toast('Offline mode is off: the service worker failed to register. Settings → App & install → Repair worker.', 'warn', 9000);
  });

  // Pointer-following card glow: one delegated listener, pointer devices only.
  void import('./ui/glow').then((mod) => mod.installHoverGlow());

  // Installed Android build: tell the user when a newer APK has been published.
  void import('./app/updateNotice').then((mod) => mod.checkForNewApk());

  // One quiet reminder after the banner has been snoozed. Never in an embed.
  void import('./app/socialNudge').then((nudge) =>
    nudge.maybeShowJoinToast(window.location.hash.startsWith('#/embed')),
  );

  // The PWA manager owns service-worker registration and update prompts.
  document.documentElement.classList.toggle('is-standalone', window.matchMedia('(display-mode: standalone)').matches);
}

void bootstrap();
