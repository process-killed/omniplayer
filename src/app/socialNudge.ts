/**
 * The join prompt.
 *
 * The brief was "force them to join, but not too much". This is the strongest
 * version that is still honest: a real banner on the library, both channels,
 * and a permanent way out. It never blocks playback, never covers the player,
 * and never appears in an embed — gating a local-first player behind a channel
 * join would lose more people than it converts.
 */
import { el, toastAction } from '../ui/dom';
import { icon } from '../ui/icons';

const TELEGRAM = 'https://t.me/Process_killed';
const GITHUB = 'https://github.com/process-killed';

const KEY_VISITS = 'omniplay:visits';
const KEY_SNOOZE = 'omniplay:nudge-snooze';
const KEY_OFF = 'omniplay:nudge-off';

const MIN_VISITS = 2;
const SNOOZE_DAYS = 5;

const read = (key: string): string => {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
};
const write = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: the prompt simply never appears */
  }
};

let banner: HTMLElement | null = null;

/** Remove any existing banner (route change, dismissal). */
export function hideJoinBanner(): void {
  banner?.remove();
  banner = null;
}

/**
 * Show the join banner in the given host, if this visitor is due for one.
 * Returns true when a banner was shown.
 */
export function showJoinBanner(host: HTMLElement): boolean {
  if (read(KEY_OFF) === '1') return false;

  const visits = Number(read(KEY_VISITS) || '0') + 1;
  write(KEY_VISITS, String(visits));
  if (visits < MIN_VISITS) return false;

  const snoozedUntil = Number(read(KEY_SNOOZE) || '0');
  if (snoozedUntil && Date.now() < snoozedUntil) return false;

  hideJoinBanner();
  banner = el('div', { class: 'join-banner' });
  banner.innerHTML = `
    <span class="join-banner__icon">${icon('message', 18)}</span>
    <div class="join-banner__text">
      <b>Stay in the loop</b>
      <span>New releases and quick answers on Telegram. Code and issues on GitHub.</span>
    </div>
    <div class="join-banner__actions">
      <a class="btn btn--primary btn--sm" href="${TELEGRAM}" target="_blank" rel="noopener noreferrer">Join Telegram</a>
      <a class="btn btn--sm" href="${GITHUB}" target="_blank" rel="noopener noreferrer">GitHub</a>
      <button class="btn btn--sm join-banner__later" type="button">Later</button>
      <button class="join-banner__close" type="button" aria-label="Do not show this again" title="Do not show this again">${icon('x', 14)}</button>
    </div>`;

  banner.querySelector('.join-banner__later')?.addEventListener('click', () => {
    write(KEY_SNOOZE, String(Date.now() + SNOOZE_DAYS * 24 * 60 * 60 * 1000));
    hideJoinBanner();
  });
  banner.querySelector('.join-banner__close')?.addEventListener('click', () => {
    write(KEY_OFF, '1');
    hideJoinBanner();
  });

  host.prepend(banner);
  return true;
}

/**
 * A single toast reminder, used once the banner has been dismissed with "Later".
 * Deliberately quiet: one line, one action, no countdown.
 */
export function maybeShowJoinToast(isEmbed: boolean): void {
  if (isEmbed || read(KEY_OFF) === '1') return;
  if (Number(read(KEY_VISITS) || '0') < MIN_VISITS) return;
  window.setTimeout(() => {
    toastAction('Releases and support live on Telegram.', 'Join', () => window.open(TELEGRAM, '_blank', 'noopener'), 10000);
  }, 8000);
}
