/**
 * "Why can't I install this?" — a real checklist instead of a guess.
 *
 * Every browser requirement for installability is tested from the page itself,
 * so the answer is specific: wrong MIME type, missing icon, no service worker,
 * or simply "this browser has no install API, use the menu".
 */

export interface CheckLine {
  label: string;
  ok: boolean;
  detail: string;
}

const MIME_OK = 'application/manifest+json';

export async function runPwaCheck(): Promise<CheckLine[]> {
  const lines: CheckLine[] = [];
  const { isNativeApp } = await import('./native');

  const secure = window.isSecureContext || location.hostname === 'localhost';
  lines.push({
    label: 'Secure context (HTTPS)',
    ok: secure,
    detail: secure ? 'The page is served over HTTPS.' : 'Service workers and install need HTTPS.',
  });

  // Manifest: reachable, JSON, and with the fields Chrome insists on.
  let manifest: Record<string, unknown> | null = null;
  try {
    const href = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.href ?? './manifest.webmanifest';
    const response = await fetch(href, { cache: 'no-store' });
    const type = response.headers.get('content-type') ?? '';
    manifest = await response.json().catch(() => null);
    lines.push({
      label: 'Manifest is served as JSON',
      ok: response.ok && !!manifest && type.includes('json'),
      detail: response.ok ? `${response.status} · ${type || 'no content-type'}` : `HTTP ${response.status}`,
    });
  } catch {
    lines.push({ label: 'Manifest is reachable', ok: false, detail: 'Could not fetch manifest.webmanifest' });
  }

  const icons = (manifest?.icons as Array<{ sizes?: string; src?: string; type?: string }> | undefined) ?? [];
  const hasLarge = icons.some((icon) => (icon.sizes ?? '').includes('512') || (icon.sizes ?? '').includes('any'));
  const has192 = icons.some((icon) => (icon.sizes ?? '').includes('192'));
  lines.push({
    label: 'Icons at 192 px and 512 px',
    ok: has192 && hasLarge,
    detail: `${icons.length} declared${has192 ? '' : ' · 192 missing'}${hasLarge ? '' : ' · 512 missing'}`,
  });

  // Declaring an icon is not the same as the browser being able to load it —
  // a broken or missing file is why the install dialog shows a letter instead.
  const iconResults = await Promise.all(
    icons.map(async (icon) => {
      const src = icon.src ?? '';
      if (!src || src.startsWith('data:')) return { src, ok: true, detail: 'inline' };
      try {
        const response = await fetch(src, { cache: 'no-store' });
        if (!response.ok) return { src, ok: false, detail: `HTTP ${response.status}` };
        const type = response.headers.get('content-type') ?? '';
        const blob = await response.blob();
        if (!type.startsWith('image/') || blob.size < 200) {
          return { src, ok: false, detail: `${type || 'no type'} · ${blob.size} bytes` };
        }
        return { src, ok: true, detail: `${type} · ${(blob.size / 1024).toFixed(1)} kB` };
      } catch {
        return { src, ok: false, detail: 'could not fetch' };
      }
    }),
  );
  const brokenIcons = iconResults.filter((entry) => !entry.ok);
  lines.push({
    label: 'Every icon file loads',
    ok: brokenIcons.length === 0,
    detail: brokenIcons.length
      ? brokenIcons.map((entry) => `${entry.src} → ${entry.detail}`).join(' · ')
      : `${iconResults.length} files fetched successfully`,
  });

  if (manifest) {
    const display = String(manifest.display ?? '');
    lines.push({
      label: 'Display mode is app-like',
      ok: ['standalone', 'fullscreen', 'minimal-ui'].includes(display),
      detail: display || 'display is missing',
    });
  }

  // Service worker: the install criteria require one with a fetch handler.
  let swLine: CheckLine = { label: 'Service worker is active', ok: false, detail: 'Not registered' };
  // A worker that failed to parse is the classic cause of "install never appears
  // but Create shortcut still works", so surface the reason.
  const { pwa } = await import('./pwa');
  const failure = pwa.registrationFailure;
  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const active = registration?.active;
      swLine = {
        label: 'Service worker is active',
        ok: !!active,
        detail: active
          ? `scope ${registration?.scope ?? '/'}`
          : failure
            ? `failed: ${failure}`
            : registration
              ? 'registered but not active yet — reload once'
              : 'not registered',
      };
    } catch {
      swLine = { label: 'Service worker is active', ok: false, detail: 'getRegistration() failed' };
    }
  } else {
    swLine = { label: 'Service worker support', ok: false, detail: 'This browser has no service workers' };
  }
  lines.push(swLine);

  if (isNativeApp()) {
    lines.push({
      label: 'Running as the Android app',
      ok: true,
      detail: 'The APK bundles its own files — a service worker and an install prompt are not used here.',
    });
    return lines;
  }

  const standalone = window.matchMedia('(display-mode: standalone)').matches;
  const { installPromptAvailable, detectInstalledApp } = await import('./installPrompt');
  const promptReady = installPromptAvailable();
  const installedApp = await detectInstalledApp();

  // The three states that look identical from the outside but need different
  // fixes. `controller` is the one that matters most: an active worker that does
  // not control *this page* still blocks the install prompt.
  const controlled = !!navigator.serviceWorker?.controller;

  let promptDetail: string;
  let promptOk = false;
  if (standalone) {
    promptOk = true;
    promptDetail = 'Already running as an installed app.';
  } else if (promptReady) {
    promptOk = true;
    promptDetail = 'The browser has offered installation — the Install button will work.';
  } else if (installedApp) {
    promptOk = true;
    promptDetail = 'OmniPlay is installed on this device. Open it from your app list — Chrome does not offer the prompt again.';
  } else if (!controlled) {
    promptDetail = 'The worker is registered but does not control this page yet. Reload once, then check again.';
  } else {
    promptDetail =
      'No prompt yet. Chrome needs the manifest, icons, HTTPS and an active worker — all pass above — plus a little engagement; the install icon also appears in the address bar when ready.';
  }

  lines.push({ label: 'Install prompt', ok: promptOk, detail: promptDetail });

  lines.push({
    label: 'Service worker controls this page',
    ok: controlled,
    detail: controlled ? 'Yes — installation can be offered.' : 'No — reload the page once so the worker takes control.',
  });

  return lines;
}

/** Human-readable instructions for the platform, used when no prompt exists. */
export function installInstructions(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return 'Safari → Share → Add to Home Screen.';
  if (/Android/i.test(ua)) return 'Chrome → ⋮ menu → “Add to Home screen” / “Install app”.';
  if (/Firefox/i.test(ua)) return 'Firefox does not install web apps on desktop; use Chrome or Edge.';
  return 'Chrome or Edge → the install icon in the address bar.';
}

export { MIME_OK };
