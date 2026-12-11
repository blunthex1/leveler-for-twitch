// Builds dist-firefox/ from the already-built dist/ (run tools/build.mjs first).
// Nothing in this extension needs page-world code, so only the manifest differs: background isn't used at all here,
// so the changes are just Firefox's own add-on ID and minimum version instead of minimum_chrome_version.
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
if (!existsSync(root + 'dist/manifest.json')) { console.error('dist/ not found — run `node tools/build.mjs` first.'); process.exit(1); }
rmSync(root + 'dist-firefox', { recursive: true, force: true });
cpSync(root + 'dist', root + 'dist-firefox', { recursive: true });
const m = JSON.parse(readFileSync(root + 'dist-firefox/manifest.json', 'utf8'));
delete m.minimum_chrome_version;
m.browser_specific_settings = { gecko: { id: 'leveler-for-twitch@local', strict_min_version: '115.0' } };
writeFileSync(root + 'dist-firefox/manifest.json', JSON.stringify(m, null, 2));
console.log('built dist-firefox/ (version ' + m.version + ')');
