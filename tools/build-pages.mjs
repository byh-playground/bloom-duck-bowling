import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';

const OUT = 'dist/pages';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const FILE of [
    '.nojekyll',
    'assets',
    'src',
    'styles',
    'manifest.webmanifest',
    'pwa',
    'sw.js',
    'index.html',
    'bloom-publisher.json',
])
    cpSync(FILE, OUT + '/' + FILE, { recursive: true });
const RUN = (command) =>
    execFileSync(
        process.execPath,
        ['.browser-kit/browser-build.mjs', command, OUT, 'tools/browser.json'],
        {
            stdio: 'inherit',
        },
    );
RUN('stage');

const CONFIG = JSON.parse(readFileSync(OUT + '/bloom-publisher.json', 'utf8'));
CONFIG.itch.include.push('gamekit-app', 'gamekit-release.json');
writeFileSync(OUT + '/bloom-publisher.json', JSON.stringify(CONFIG, null, 4) + '\n');
RUN('verify');
