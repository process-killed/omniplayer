/**
 * Pull the latest APK into the build output, so Cloudflare Pages serves it from
 * its own CDN instead of making every visitor bounce through GitHub.
 *
 * Runs automatically as `postbuild`. Fails soft: on the very first build there is
 * no release yet, and a missing APK must never break a deploy.
 */
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { dirname } from 'node:path';

const REPO = process.env.APK_REPO ?? 'process-killed/omniplayer';
const ASSET = process.env.APK_ASSET ?? 'omniplay.apk';
const OUT = process.env.APK_OUT ?? 'dist/omniplay.apk';
const URLS = [
  `https://github.com/${REPO}/releases/latest/download/${ASSET}`,
  `https://github.com/${REPO}/releases/download/apk-latest/${ASSET}`,
];
const MIN_BYTES = 1_000_000;

const log = (message) => console.log(`[apk] ${message}`);

for (const url of URLS) {
  try {
    const response = await fetch(url, { redirect: 'follow' });
    if (!response.ok) {
      log(`${response.status} from ${url}`);
      continue;
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    // A GitHub 404 page is HTML; a real APK is a zip and starts with "PK".
    const looksLikeApk = buffer.length > MIN_BYTES && buffer[0] === 0x50 && buffer[1] === 0x4b;
    if (!looksLikeApk) {
      log(`ignored ${buffer.length} bytes — not an APK`);
      continue;
    }
    await mkdir(dirname(OUT), { recursive: true });
    await writeFile(OUT, buffer);
    const { size } = await stat(OUT);
    log(`saved ${OUT} (${(size / 1024 / 1024).toFixed(2)} MB) from ${url}`);
    process.exit(0);
  } catch (error) {
    log(`failed ${url}: ${error instanceof Error ? error.message : error}`);
  }
}

log('no APK available yet — skipping (the site still builds)');
