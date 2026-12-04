import type { PageContext, PageInstance } from './types';
import { el, copyText, toast } from '../dom';
import { icon } from '../icons';
import { notice, pageHead } from '../components';

/**
 * Contact & community.
 *
 * Everything here is a plain link — no forms, no email harvesting, no tracking.
 * A player that runs entirely on the device should not ask for anything it does
 * not need.
 */

const GITHUB_USER = 'https://github.com/process-killed';
const GITHUB_REPO = 'https://github.com/process-killed/omniplayer';
const GITHUB_ISSUES = 'https://github.com/process-killed/omniplayer/issues/new/choose';
const TELEGRAM = 'https://t.me/Process_killed';

interface Channel {
  title: string;
  subtitle: string;
  description: string;
  href: string;
  label: string;
  iconName: string;
  accent: string;
}

const CHANNELS: Channel[] = [
  {
    title: 'Telegram',
    subtitle: '@Process_killed',
    description: 'The fastest way to reach me — updates, release notes and quick answers.',
    href: TELEGRAM,
    label: 'Open Telegram',
    iconName: 'message',
    accent: '#29a9eb',
  },
  {
    title: 'GitHub',
    subtitle: 'process-killed',
    description: 'Source code, releases and the issue tracker. Star the repo if it is useful.',
    href: GITHUB_REPO,
    label: 'Open GitHub',
    iconName: 'code',
    accent: '#8b7dff',
  },
  {
    title: 'Report a problem',
    subtitle: 'Issues',
    description: 'A bug report with the Diagnostics JSON gets fixed fastest.',
    href: GITHUB_ISSUES,
    label: 'File an issue',
    iconName: 'alert',
    accent: '#f87171',
  },
];

export function createContactPage(_ctx: PageContext): PageInstance {
  const root = el('div', { class: 'page' });
  const grid = el('div', { class: 'contact-grid' });

  for (const channel of CHANNELS) {
    const card = el('a', {
      class: 'contact-card',
      href: channel.href,
      target: '_blank',
      rel: 'noopener noreferrer',
    });
    card.style.setProperty('--contact-accent', channel.accent);
    card.innerHTML = `
      <span class="contact-card__icon">${icon(channel.iconName, 22)}</span>
      <span class="contact-card__body">
        <b>${channel.title}</b>
        <span class="contact-card__sub">${channel.subtitle}</span>
        <span class="contact-card__desc">${channel.description}</span>
      </span>
      <span class="contact-card__go">${channel.label} ${icon('externalLink', 14)}</span>`;
    grid.append(card);
  }

  const copyGithub = el('button', { class: 'btn btn--sm', type: 'button' });
  copyGithub.innerHTML = `${icon('copy', 14)} Copy GitHub link`;
  copyGithub.addEventListener('click', async () => {
    const ok = await copyText(GITHUB_USER);
    toast(ok ? 'GitHub link copied' : 'Clipboard blocked', ok ? 'ok' : 'warn');
  });

  const copyTelegram = el('button', { class: 'btn btn--sm', type: 'button' });
  copyTelegram.innerHTML = `${icon('copy', 14)} Copy Telegram link`;
  copyTelegram.addEventListener('click', async () => {
    const ok = await copyText(TELEGRAM);
    toast(ok ? 'Telegram link copied' : 'Clipboard blocked', ok ? 'ok' : 'warn');
  });

  root.append(
    pageHead(
      'Contact',
      'OmniPlay is built by one person. Telegram is the quickest reply; GitHub is where bugs and features live.',
      [copyGithub, copyTelegram],
    ),
    grid,
    notice(
      'No account is needed to use OmniPlay, and joining the channel is entirely optional — nothing in the player is gated behind it.',
      'info',
    ),
    el('div', { class: 'card' }, [
      el('div', { class: 'card__title' }, [el('span', { text: 'Before you write' })]),
      el('ul', { class: 'dev-list', html: `
        <li><b>Playback problem?</b> Copy the JSON from <b>Diagnostics</b> — engine, container, codecs and the CORS result are all in there.</li>
        <li><b>Layout problem?</b> Say the window size. Most bugs are one viewport wide.</li>
        <li><b>Feature idea?</b> Describe the problem you hit, not only the solution — that is what makes it buildable.</li>
      ` }),
    ]),
  );

  return { el: root };
}
