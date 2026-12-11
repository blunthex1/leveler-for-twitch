// A realistically LOUD talker: bursts near full level (about -6 dB) with short pauses, like speech.
import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const [, , EXT, LABEL] = process.argv;
const MEDIA = readFileSync('/tmp/loudtalk.webm');
const PAGE = `<html><body><video id="v" muted loop></video><script>localStorage.setItem('tvl-debug','1');
fetch('/m.webm').then(r=>r.blob()).then(b=>{const v=document.getElementById('v'); v.src=URL.createObjectURL(b); window.ready=true;});</script></body></html>`;
const ctx = await chromium.launchPersistentContext('/tmp/lt' + Date.now(), { headless: true, channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
await ctx.route(/twitch\.tv\/m\.webm/, (r) => r.fulfill({ contentType: 'video/webm', body: MEDIA }));
await ctx.route(/twitch\.tv\/(?!m\.webm)/, (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
const pg = await ctx.newPage(); await pg.goto('chrome://extensions'); await pg.waitForTimeout(400);
const id = await pg.evaluate(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id);
await pg.goto(`chrome-extension://${id}/manifest.json`); await pg.evaluate(() => chrome.storage.local.set({ levelerSettings: { enabled: false, strength: 'medium', boost: 0, autoVolume: true, autoMax: 18, autoMin: -12 } }));
const p = await ctx.newPage(); await p.goto('https://www.twitch.tv/x'); await p.waitForFunction(() => window.ready); await p.mouse.click(5, 5);
await p.evaluate(() => { const v = document.getElementById('v'); v.muted = false; return v.play(); });
const rows = []; let maxRaw = -99;
for (let i = 0; i < 40; i++) { await p.waitForTimeout(250); const d = await p.evaluate(() => ({ ...document.documentElement.dataset })); maxRaw = Math.max(maxRaw, Number(d.tvlRaw)); if (i % 8 === 7) rows.push(`${((i + 1) / 4).toFixed(0)}s est ${d.tvlLoud} auto ${d.tvlAuto}`); }
console.log(`${LABEL}: loud talker, bursts measure up to ${maxRaw.toFixed(1)} dB | ` + rows.join(' | '));
await ctx.close();
