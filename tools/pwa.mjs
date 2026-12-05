import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

// The builder and browser runtime share the immutable GameKit dist commit in index.html.
const expectedHash = 'f4f213c2bec77e4cce2c6fa64434d127b09d382f75b487c9a55750bac1bea80f';
const builder = await readFile(new URL('../vendor/gamekit/pwa-build.mjs', import.meta.url));
if (createHash('sha256').update(builder).digest('hex') !== expectedHash)
    throw new Error('Pinned GameKit PWA builder checksum mismatch');

// Temporary, hash-guarded compatibility patch for GameKit issue #271.
// Keep the vendor dist bytes intact; remove this patch when the pinned upstream fix lands.
function patchNavigationCache(source) {
    const replacements = [
        [
            `  async function offline(request, error) {`,
            `  // Static app shells use a single latest cache entry per path, not per locale query.
  function navigationCacheKey(request) {
    if (request.mode !== "navigate") return request;
    const address = new URL(request.url);
    address.search = "";
    address.hash = "";
    if (address.pathname.endsWith("/")) address.pathname += "index.html";
    return address.href;
  }
  async function offline(request, error) {`,
        ],
        [
            `    let response = await STORE.match(request, { ignoreSearch: NAVIGATE });
    const ADDRESS = new URL(request.url);
    if (!response && NAVIGATE && ADDRESS.pathname.endsWith("/")) {
      response = await STORE.match(new URL("index.html", ADDRESS).href);
    }`,
            `    const KEY = navigationCacheKey(request);
    let response = await STORE.match(KEY);
    if (!response && NAVIGATE) {
      response = await STORE.match(request, { ignoreSearch: true }) ||
        await STORE.match(KEY, { ignoreSearch: true });
    }`,
        ],
        [
            `store.put(REQUEST, COPY)`,
            `store.put(navigationCacheKey(REQUEST), COPY)`,
        ],
    ];
    for (const [before, after] of replacements) {
        if (source.split(before).length !== 2)
            throw new Error('GameKit PWA navigation patch anchor changed: ' + before);
        source = source.replace(before, after);
    }
    return source;
}

const temp = await mkdtemp(join(tmpdir(), 'duck-bowling-pwa-'));
try {
    const patchedBuilder = join(temp, 'pwa-build.mjs');
    await writeFile(patchedBuilder, patchNavigationCache(builder.toString('utf8')));
    const { buildPwa } = await import(pathToFileURL(patchedBuilder).href);
    // Reuse the existing hero illustration, with a centered 1200:630 crop.
    const hero = await readFile('assets/duck-hero.svg', 'utf8');
    const match = hero.match(/viewBox="([\d. -]+)"/);
    const [x, y, width, height] = match?.[1].trim().split(/\s+/).map(Number) ?? [];
    if (!(width > 0 && height > 0)) throw new Error('Hero SVG has no positive viewBox');
    const ratio = 1200 / 630;
    const cropWidth = Math.min(width, height * ratio);
    const cropHeight = cropWidth / ratio;
    const share = join(temp, 'share.svg');
    await writeFile(
        share,
        hero.replace(
            match[0],
            `viewBox="${x + (width - cropWidth) / 2} ${y + (height - cropHeight) / 2} ${cropWidth} ${cropHeight}"`,
        ),
    );
    const result = await buildPwa({
        chromium,
        name: 'Duck Bowling',
        shortName: 'Duck Bowling',
        description: 'Dash as a duck and roll bowling balls to knock down incoming pins.',
        lang: 'en',
        icon: 'assets/duck-mark.svg',
        share,
        themeColor: '#e8e9d8',
        backgroundColor: '#e8e9d8',
        startUrl: './',
        scope: './',
        siteUrl: 'https://byh-playground.github.io/bloom-duck-bowling/',
        html: 'index.html',
        out: '.',
        check: process.argv.includes('--check'),
    });
    console.log('PWA files:', result.files.join(', '));
    console.log('Changed:', result.changed.join(', ') || 'none');
} finally {
    await rm(temp, { recursive: true, force: true });
}
