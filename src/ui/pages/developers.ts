import type { PageContext, PageInstance } from './types';
import { el, esc, copyText, toast } from '../dom';
import { icon } from '../icons';
import { notice, pageHead } from '../components';
import { DEFAULT_EMBED, buildEmbedUrl, buildIframeCode, type EmbedOptions } from '../../app/embed';
import { PROTOCOL_VERSION, type MountedPlayer } from '../../app/embedApi';

/**
 * Developer documentation.
 *
 * Written to be read top-to-bottom by someone who has never seen this player:
 * one working example first, then recipes for the common jobs, then the full
 * reference for when something needs looking up. Every snippet is real and every
 * preview is the actual player.
 */

const EXAMPLE_HLS = 'https://content.jwplatform.com/manifests/vM7nH0Kl.m3u8';
const EXAMPLE_MP4 = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4';

export function createDevelopersPage(_ctx: PageContext): PageInstance {
  const root = el('div', { class: 'page' });
  const origin = `${window.location.origin}${window.location.pathname}`.replace(/\/$/, '');

  const urlFor = (overrides: Partial<EmbedOptions> = {}) =>
    buildEmbedUrl(`${origin}/`, { ...DEFAULT_EMBED, src: EXAMPLE_HLS, ...overrides });

  /* --------------------------------------------------------------- helpers */

  const code = (label: string, body: string, hint?: string): HTMLElement => {
    const wrap = el('div', { class: 'dev-block' });
    const head = el('div', { class: 'dev-block__head' });
    head.innerHTML = `<span>${esc(label)}</span>`;
    const copy = el('button', { class: 'dev-copy', type: 'button' });
    copy.innerHTML = `${icon('copy', 13)} Copy`;
    copy.addEventListener('click', async () => {
      const ok = await copyText(body);
      copy.innerHTML = ok ? `${icon('check', 13)} Copied` : `${icon('x', 13)} Blocked`;
      toast(ok ? `${label} copied` : 'Clipboard blocked', ok ? 'ok' : 'warn');
      setTimeout(() => {
        copy.innerHTML = `${icon('copy', 13)} Copy`;
      }, 1600);
    });
    head.append(copy);
    const pre = el('pre', { class: 'dev-code' });
    pre.textContent = body;
    wrap.append(head, pre);
    if (hint) {
      const note = el('p', { class: 'dev-hint' });
      note.textContent = hint;
      wrap.append(note);
    }
    return wrap;
  };

  const step = (number: string, title: string, body: string, extra?: HTMLElement): HTMLElement => {
    const node = el('div', { class: 'dev-step' });
    node.innerHTML = `<span class="dev-step__n">${esc(number)}</span><div><b>${esc(title)}</b><p>${body}</p></div>`;
    if (extra) node.append(extra);
    return node;
  };

  /* ------------------------------------------------------------ playground */

  const playground = el('div', { class: 'dev-playground' });
  const status = el('div', { class: 'dev-status', text: 'Ready.' });
  let controller: MountedPlayer | null = null;

  const load = (src: string, extra: Partial<Record<string, string>> = {}) => {
    controller?.destroy();
    playground.innerHTML = '';
    const query = new URLSearchParams({ src, muted: '1', ...extra });
    const url = `${origin}/#/embed?${query.toString()}`;
    const frame = document.createElement('iframe');
    frame.src = url;
    frame.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture');
    frame.setAttribute('allowfullscreen', 'true');
    frame.style.cssText = 'width:100%;height:100%;border:0;display:block';
    playground.append(frame);
    status.textContent = `Loading ${src.split('/').pop()?.slice(0, 32)}…`;
    window.setTimeout(() => {
      status.textContent = 'This is a real iframe using the URL above — the same thing your page would embed.';
    }, 1200);
  };

  const preset = (label: string, src: string, extra: Record<string, string> = {}) => {
    const button = el('button', { class: 'btn btn--sm', type: 'button', text: label });
    button.addEventListener('click', () => load(src, extra));
    return button;
  };

  /* ---------------------------------------------------------------- recipes */

  const recipes: Array<{ title: string; when: string; snippet: string; hint: string }> = [
    {
      title: 'Play a normal video file',
      when: 'An MP4 or WebM link that already works in a browser.',
      snippet: buildIframeCode(urlFor({ src: EXAMPLE_MP4 }), { ...DEFAULT_EMBED, src: EXAMPLE_MP4 }),
      hint: 'The wrapper keeps a 16:9 box, so the page does not jump when the player loads.',
    },
    {
      title: 'Play an HLS stream',
      when: 'A .m3u8 playlist, e.g. a live channel or an adaptive VOD.',
      snippet: buildIframeCode(urlFor({ src: EXAMPLE_HLS }), { ...DEFAULT_EMBED, src: EXAMPLE_HLS }),
      hint: 'The player picks HLS.js automatically; nothing extra to configure.',
    },
    {
      title: 'Autoplaying hero banner',
      when: 'A muted background video on a landing page.',
      snippet: `<div style="position:relative;width:100%;aspect-ratio:16/9">
  <iframe
    src="${urlFor({ src: EXAMPLE_MP4, autoplay: true, muted: true, controls: false, chromeless: true, branding: false })}"
    style="position:absolute;inset:0;width:100%;height:100%;border:0"
    allow="autoplay; fullscreen"
    allowfullscreen
  ></iframe>
</div>`,
      hint: 'Unmuted autoplay is blocked by every browser. Muted is the only reliable form.',
    },
    {
      title: 'Episode chain (playlist)',
      when: 'Several files that should play one after another.',
      snippet: `${urlFor({ src: EXAMPLE_MP4, playlist: [EXAMPLE_MP4, EXAMPLE_MP4] })}`,
      hint: 'Each URL plays when the previous one ends — no JavaScript on your side.',
    },
    {
      title: 'White-label with your watermark',
      when: 'You want your brand on the video, not ours.',
      snippet: `${urlFor({
        src: EXAMPLE_MP4,
        branding: false,
        wmText: 'yoursite.com',
        wmPosition: 'br',
        wmLink: 'https://example.com',
      })}`,
      hint: 'Add wm=<image-url> to show a logo instead of text. wmpos takes tl, tr, bl or br.',
    },
    {
      title: 'Drive it from your own buttons',
      when: 'Your page has its own play/pause UI.',
      snippet: `const frame = document.querySelector('iframe');

// Host → player
frame.contentWindow.postMessage({ omniplay: 'toggle' }, '*');
frame.contentWindow.postMessage({ omniplay: 'seek', value: 42 }, '*');

// Player → host
window.addEventListener('message', (event) => {
  const data = event.data;
  if (data?.omniplay === 'timeupdate') console.log(data.currentTime, data.duration);
});`,
      hint: 'Works with no import at all — useful when you cannot add a bundler step.',
    },
  ];

  const recipeHost = el('div', { class: 'dev-recipes' });
  for (const recipe of recipes) {
    const card = el('div', { class: 'dev-recipe' });
    const head = el('div', { class: 'dev-recipe__head' });
    head.innerHTML = `<b>${esc(recipe.title)}</b><span>${esc(recipe.when)}</span>`;
    card.append(head, code(recipe.title, recipe.snippet, recipe.hint));
    recipeHost.append(card);
  }

  /* ------------------------------------------------------------- reference */

  interface Param {
    name: string;
    def: string;
    what: string;
    example: string;
    group: 'playback' | 'look' | 'branding' | 'behaviour';
  }

  const params: Param[] = [
    { name: 'src', def: 'required', what: 'The media URL: file, .m3u8, .mpd, or magnet link.', example: 'src=https://host/v.mp4', group: 'playback' },
    { name: 'start / t', def: '0', what: 'Start position in seconds. `t` is an alias for share links.', example: 'start=90', group: 'playback' },
    { name: 'end', def: '—', what: 'Stop playback at this second.', example: 'end=180', group: 'playback' },
    { name: 'autoplay', def: '0', what: 'Start immediately. Only works when muted.', example: 'autoplay=1&muted=1', group: 'playback' },
    { name: 'muted', def: '0', what: 'Start muted.', example: 'muted=1', group: 'playback' },
    { name: 'loop', def: '0', what: 'Repeat the current source.', example: 'loop=1', group: 'playback' },
    { name: 'playlist', def: '—', what: 'Comma-separated URLs played in order.', example: 'playlist=a.mp4,b.mp4', group: 'playback' },
    { name: 'sources', def: '—', what: 'Mirrors tried in order if the primary fails.', example: 'sources=a.mp4,b.mp4', group: 'playback' },
    { name: 'remember', def: '0', what: 'Resume where this viewer stopped.', example: 'remember=1', group: 'playback' },
    { name: 'quality', def: 'auto', what: 'Preferred quality level id.', example: 'quality=720', group: 'playback' },
    { name: 'audio', def: '—', what: 'Preferred audio language code.', example: 'audio=hi', group: 'playback' },
    { name: 'subtitle', def: '—', what: 'Preferred subtitle language code.', example: 'subtitle=en', group: 'playback' },
    { name: 'sub', def: '—', what: 'External subtitle file (SRT, VTT, ASS).', example: 'sub=https://host/ep.srt', group: 'playback' },
    { name: 'controls', def: '1', what: '0 hides every control; gestures still work.', example: 'controls=0', group: 'look' },
    { name: 'chromeless', def: '0', what: 'Hides all bars and the centre button.', example: 'chromeless=1', group: 'look' },
    { name: 'aspect', def: '—', what: 'Force a display ratio.', example: 'aspect=21:9', group: 'look' },
    { name: 'accent', def: '—', what: 'Brand colour as a hex value.', example: 'accent=%23ff6600', group: 'look' },
    { name: 'theme', def: 'dark', what: 'Player surface theme.', example: 'theme=light', group: 'look' },
    { name: 'branding', def: '1', what: '0 hides the engine badge and title bar.', example: 'branding=0', group: 'branding' },
    { name: 'wm', def: '—', what: 'Watermark image URL.', example: 'wm=https://host/logo.png', group: 'branding' },
    { name: 'wmtext', def: '—', what: 'Watermark text, alone or beside the image.', example: 'wmtext=yoursite.com', group: 'branding' },
    { name: 'wmpos', def: 'br', what: 'Corner: tl, tr, bl, br.', example: 'wmpos=tr', group: 'branding' },
    { name: 'wmsize', def: '36', what: 'Watermark height in px.', example: 'wmsize=48', group: 'branding' },
    { name: 'wmopacity', def: '0.85', what: 'How strongly the mark shows.', example: 'wmopacity=0.6', group: 'branding' },
    { name: 'wmlink', def: '—', what: 'Makes the watermark clickable.', example: 'wmlink=https://t.me/you', group: 'branding' },
    { name: 'pip', def: '1', what: '0 hides Picture-in-Picture.', example: 'pip=0', group: 'behaviour' },
    { name: 'keyboard', def: '1', what: '0 disables keyboard shortcuts.', example: 'keyboard=0', group: 'behaviour' },
    { name: 'download', def: '1', what: '0 hides the download entry.', example: 'download=0', group: 'behaviour' },
    { name: 'origins', def: '—', what: 'Parent origins allowed to send commands.', example: 'origins=https://yoursite.com', group: 'behaviour' },
  ];

  const search = el('input', { class: 'input', type: 'search', placeholder: 'Filter parameters — try “watermark” or “autoplay”' });
  const tableHost = el('div', { class: 'dev-table' });

  const renderTable = () => {
    const term = search.value.trim().toLowerCase();
    const shown = params.filter(
      (param) =>
        !term ||
        param.name.toLowerCase().includes(term) ||
        param.what.toLowerCase().includes(term) ||
        param.group.includes(term),
    );
    tableHost.innerHTML = `
      <div class="dev-table__row dev-table__row--head"><span>Parameter</span><span>Default</span><span>What it does</span><span>Example</span></div>
      ${
        shown.length
          ? shown
              .map(
                (param) => `<div class="dev-table__row">
                  <code>${esc(param.name)}</code>
                  <span class="muted">${esc(param.def)}</span>
                  <span>${esc(param.what)}</span>
                  <code class="muted">${esc(param.example)}</code>
                </div>`,
              )
              .join('')
          : '<div class="dev-table__row"><span class="muted">Nothing matches that.</span></div>'
      }`;
  };
  search.addEventListener('input', renderTable);

  /* -------------------------------------------------------------- protocol */

  const commands: Array<[string, string, string]> = [
    ['play', '—', 'Start playback'],
    ['pause', '—', 'Pause'],
    ['toggle', '—', 'Play or pause'],
    ['seek', 'seconds', 'Jump to a position'],
    ['volume', '0–1', 'Set volume'],
    ['muted', 'true / false', 'Mute or unmute'],
    ['rate', '0.25–4', 'Playback speed'],
    ['load', 'url', 'Load a different source'],
    ['subtitle', 'url', 'Load an external subtitle'],
    ['quality', 'level id | "auto"', 'Pick a quality level'],
    ['audio', 'track id | index', 'Pick an audio track'],
    ['danmaku', 'true / false', 'Toggle bullet comments'],
    ['fullscreen', '—', 'Enter or leave fullscreen'],
    ['getState', '—', 'Ask for a state-reply'],
  ];

  const events: Array<[string, string]> = [
    ['ready', 'Player mounted and the source resolved'],
    ['state', 'playing / paused / buffering changed'],
    ['timeupdate', 'Progress, throttled to ~4 Hz'],
    ['ended', 'Playback reached the end'],
    ['error', 'Playback failed — includes code and message'],
    ['tracks', 'Audio, subtitle and quality lists'],
    ['state-reply', 'Answer to getState'],
    ['closed', 'The viewer dismissed the player'],
  ];

  /* --------------------------------------------------------------- layout */

  root.append(
    pageHead(
      'For developers',
      'Put OmniPlay on any page. No SDK to install, no build step — one iframe and, if you want, a tiny message protocol.',
      [
        (() => {
          const button = el('button', { class: 'btn btn--sm', type: 'button', text: 'Copy quick-start' });
          button.addEventListener('click', async () => {
            const ok = await copyText(buildIframeCode(urlFor({ src: EXAMPLE_MP4 }), { ...DEFAULT_EMBED, src: EXAMPLE_MP4 }));
            toast(ok ? 'Quick-start snippet copied' : 'Clipboard blocked', ok ? 'ok' : 'warn');
          });
          return button;
        })(),
      ],
    ),

    el('div', { class: 'card' }, [
      el('div', { class: 'card__title' }, [el('span', { text: 'Start here' })]),
      step('1', 'Pick a media URL', 'Anything the browser can fetch: an MP4, an HLS playlist, a DASH manifest, or a magnet link.'),
      step('2', 'Build the embed URL', 'Append it as <code>?src=</code> — encoded — to this site’s address. That single URL is the whole integration.'),
      step('3', 'Drop it in an iframe', 'Add <code>allowfullscreen</code> and the <code>allow</code> list, and you are done.'),
      el('div', { class: 'row', style: { marginTop: '12px', gap: '8px', flexWrap: 'wrap' } }, [
        preset('Try HLS', EXAMPLE_HLS),
        preset('Try MP4', EXAMPLE_MP4),
        preset('Try with watermark', EXAMPLE_MP4, { wmtext: 'process killed', wmpos: 'tr' }),
      ]),
      playground,
      status,
    ]),

    el('div', { class: 'card' }, [
      el('div', { class: 'card__title' }, [el('span', { text: 'Recipes' })]),
      el('p', { class: 'muted', text: 'Copy the one that matches what you are building. Each is complete.' }),
      recipeHost,
    ]),

    el('div', { class: 'card' }, [
      el('div', { class: 'card__title' }, [el('span', { text: 'Every parameter' })]),
      el('p', { class: 'muted', text: 'URL-encode values. Booleans accept 1/0 or true/false. Unknown parameters are ignored, never fatal.' }),
      search,
      tableHost,
    ]),

    el('div', { class: 'card' }, [
      el('div', { class: 'card__title' }, [el('span', { text: `Message protocol (v${PROTOCOL_VERSION})` })]),
      el('p', {
        class: 'muted',
        text: 'Host → player: frame.contentWindow.postMessage({ omniplay: "<command>", value? }, "*"). Player → host: listen for "message" and read event.data.omniplay.',
      }),
      el('h3', { class: 'dev-h3', text: 'Commands you can send' }),
      el('div', { class: 'dev-table dev-table--two', html: `
        <div class="dev-table__row dev-table__row--head"><span>Command</span><span>Value</span><span>Effect</span></div>
        ${commands.map(([name, value, description]) => `
          <div class="dev-table__row"><code>${esc(name)}</code><span class="muted">${esc(value)}</span><span>${esc(description)}</span></div>`).join('')}` }),
      el('h3', { class: 'dev-h3', text: 'Events it sends back' }),
      el('div', { class: 'dev-table dev-table--two', html: `
        <div class="dev-table__row dev-table__row--head"><span>Event</span><span>When</span></div>
        ${events.map(([name, description]) => `
          <div class="dev-table__row"><code>${esc(name)}</code><span>${esc(description)}</span></div>`).join('')}` }),
      notice('Add origins= to the embed URL. Without it, any page that frames the player can send it commands.', 'warn'),
    ]),

    el('div', { class: 'card' }, [
      el('div', { class: 'card__title' }, [el('span', { text: 'When it does not work' })]),
      el('div', { class: 'dev-table dev-table--two', html: `
        <div class="dev-table__row dev-table__row--head"><span>You see</span><span>What it means</span></div>
        <div class="dev-table__row"><code>Black frame, no error</code><span>The host blocks browser reads (CORS). No client-side trick fixes it — the file must be served with <code>Access-Control-Allow-Origin</code>, or through a proxy you control.</span></div>
        <div class="dev-table__row"><code>Autoplay refused</code><span>Browsers only allow autoplay when muted. Use <code>autoplay=1&amp;muted=1</code> and let the viewer unmute.</span></div>
        <div class="dev-table__row"><code>Fullscreen does nothing</code><span>The iframe is missing <code>allowfullscreen</code>, or <code>fullscreen</code> is missing from the <code>allow</code> list.</span></div>
        <div class="dev-table__row"><code>iPhone fullscreen is odd</code><span>iOS fullscreens only the video element and cannot rotate the screen. The player asks the viewer to turn the device instead of faking it.</span></div>
        <div class="dev-table__row"><code>“Download” on an .m3u8</code><span>A manifest is a stream, not a file. The player says so rather than saving a text file.</span></div>
        <div class="dev-table__row"><code>Resume never works</code><span><code>remember=1</code> is keyed by URL — signed links that change each load will not match.</span></div>
      ` }),
    ]),
  );

  renderTable();
  load(EXAMPLE_HLS);

  return {
    el: root,
    destroy: () => {
      controller?.destroy();
      controller = null;
    },
  };
}
