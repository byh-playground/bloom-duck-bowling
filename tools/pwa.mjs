import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { buildPwa } from '../vendor/gamekit/pwa-build.mjs';

// The builder and browser runtime share the immutable GameKit dist commit in index.html.
const expectedHash = 'f4f213c2bec77e4cce2c6fa64434d127b09d382f75b487c9a55750bac1bea80f';
const builder = await readFile(new URL('../vendor/gamekit/pwa-build.mjs', import.meta.url));
if (createHash('sha256').update(builder).digest('hex') !== expectedHash)
    throw new Error('Pinned GameKit PWA builder checksum mismatch');

const temp = await mkdtemp(join(tmpdir(), 'duck-bowling-pwa-'));
try {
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
