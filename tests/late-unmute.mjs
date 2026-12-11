import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const EXT = process.argv[2];
const PAGE = `<html><body><video id="v" src="/m.webm" muted loop autoplay></video><script>localStorage.setItem('tvl-debug','1')</script></body></html>`;
const ctx = await chromium.launchPersistentContext('/tmp/lu' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
await ctx.route(/twitch\.tv\/m\.webm/, (r) => r.fulfill({ contentType: 'video/webm', body: readFileSync('/tmp/quiet2.webm') }));
await ctx.route(/twitch\.tv\/(?!m\.webm)/, (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
const pg = await ctx.newPage(); await pg.goto('chrome://extensions'); await pg.waitForTimeout(400);
const id = await pg.evaluate(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id);
await pg.goto(`chrome-extension://${id}/manifest.json`);
await pg.evaluate(() => chrome.storage.local.set({ levelerSettings: { enabled: false, autoVolume: true, autoMax: 18, autoMin: -12 } }));
const p = await ctx.newPage(); await p.goto('https://www.twitch.tv/x'); await p.mouse.click(5, 5); await p.waitForTimeout(8000);
await p.evaluate(() => { document.getElementById('v').muted = false; });
const t0 = Date.now(); const out = [];
for (let i = 0; i < 6; i++) { await p.waitForTimeout(1000); out.push(Number(await p.evaluate(() => document.documentElement.dataset.tvlAuto)).toFixed(1)); }
console.log(await p.evaluate(() => JSON.stringify({...document.documentElement.dataset, paused: document.getElementById('v').paused, rs: document.getElementById('v').readyState})));console.log('auto dB each second after unmute:', out.join(' '), '(quiet stream: should climb fast to +12..+18)');
await ctx.close();
