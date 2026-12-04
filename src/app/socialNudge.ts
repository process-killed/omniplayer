/**
 * A single, dismissible invitation to join the Telegram channel.
 *
 * Deliberately gentle:
 *   - never shown inside an embed or on the player itself
 *   - only after the third visit, so a first-time reader is left alone
 *   - at most once every 10 days
 *   - one click to dismiss, and "don't show again" is remembered forever
 *   - nothing is gated behind it; the app works identically if it is ignored
 */
import { toastAction } from '../ui/dom';

const TELEGRAM = 'https://t.me/Process_killed';
const KEY_VISITS = 'omniplay:visits';
const KEY_SHOWN = 'omniplay:nudge-shown';
const KEY_OFF = 'omniplay:nudge-off';

const MIN_VISITS = 3;
const COOLDOWN_DAYS = 10;

function readNumber(key: string): number {
  try {
    return Number(localStorage.getItem(key) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: the nudge simply never appears */
  }
}

export function maybeShowSocialNudge(options: { isEmbed?: boolean; isPlayer?: boolean } = {}): void {
  if (options.isEmbed || options.isPlayer) return;

  let disabled = false;
  try {
    disabled = localStorage.getItem(KEY_OFF) === '1';
  } catch {
    return;
  }
  if (disabled) return;

  const visits = readNumber(KEY_VISITS) + 1;
  write(KEY_VISITS, String(visits));
  if (visits < MIN_VISITS) return;

  const lastShown = readNumber(KEY_SHOWN);
  const cooldown = COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
  if (lastShown && Date.now() - lastShown < cooldown) return;

  write(KEY_SHOWN, String(Date.now()));

  // Wait until the first screen has settled, so this never competes with a tap.
  window.setTimeout(() => {
    toastAction(
      'Updates and quick answers live on Telegram — join if you want them.',
      'Join',
      () => window.open(TELEGRAM, '_blank', 'noopener'),
      12000,
    );

    // Offer the permanent opt-out on the same toast, without a second dialog.
    const host = document.querySelector('.toasts');
    const last = host?.lastElementChild;
    if (!last) return;
    const dismiss = document.createElement('button');
    dismiss.className = 'toast__dismiss';
    dismiss.type = 'button';
    dismiss.title = 'Do not show this again';
    dismiss.textContent = 'Don’t show again';
    dismiss.addEventListener('click', () => {
      write(KEY_OFF, '1');
      last.remove();
    });
    last.append(dismiss);
  }, 6000);
}
