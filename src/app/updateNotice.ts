/**
 * "A new APK is out" notice for the installed Android app.
 *
 * The APK cannot update itself, so it has to say when a newer build exists. The
 * signal is the rolling release's publish time compared with the time this build
 * was compiled — no version number to bump by hand, no API key.
 */
import { toastAction } from '../ui/dom';

const RELEASE_API = 'https://api.github.com/repos/process-killed/omniplayer/releases/tags/apk-latest';
const DOWNLOAD_URL = 'https://github.com/process-killed/omniplayer/releases/latest/download/omniplay.apk';
const SEEN_KEY = 'omniplay:apk-seen-release';
const CHECK_EVERY = 6 * 60 * 60 * 1000; // six hours

interface ReleaseInfo {
  published_at?: string;
  tag_name?: string;
}

function isNativeApp(): boolean {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
}

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

export async function checkForNewApk(): Promise<void> {
  if (!isNativeApp()) return;
  const buildTime = new Date(__BUILD_TIME__).getTime();
  if (!Number.isFinite(buildTime)) return;

  const lastCheck = Number(read('omniplay:apk-last-check') || '0');
  if (lastCheck && Date.now() - lastCheck < CHECK_EVERY) return;

  try {
    localStorage.setItem('omniplay:apk-last-check', String(Date.now()));
  } catch {
    /* private mode */
  }

  try {
    const response = await fetch(RELEASE_API, { headers: { Accept: 'application/vnd.github+json' } });
    if (!response.ok) return;
    const release = (await response.json()) as ReleaseInfo;
    const published = new Date(release.published_at ?? 0).getTime();
    if (!Number.isFinite(published) || published <= buildTime) return;

    // Already told about this exact release.
    const stamp = `${release.tag_name ?? ''}:${release.published_at ?? ''}`;
    if (read(SEEN_KEY) === stamp) return;
    try {
      localStorage.setItem(SEEN_KEY, stamp);
    } catch {
      /* ignore */
    }

    toastAction(
      'A new version of OmniPlay is available.',
      'Download',
      () => window.open(DOWNLOAD_URL, '_blank', 'noopener'),
      20000,
    );
  } catch {
    /* offline, rate-limited, or no release yet — never a reason to bother anyone */
  }
}
