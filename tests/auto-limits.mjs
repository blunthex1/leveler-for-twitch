import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const [, , EXT, HOST, PREFIX, LABEL, MODE] = process.argv;
const MEDIA = readFileSync('/tmp/quiet.webm');
const PAGE = `<html><body><video id="v" muted loop></video><script>localStorage.setItem('${PREFIX === 'ity' ? 'ity-audio-debug' : 'tvl-debug'}','1');
fetch('/m.webm').then(r=>r.blob()).then(b=>{const v=document.getElementById('v'); v.src=URL.createObjectURL(b); window.ready=true;});</script></body></html>`;
const ctx = await chromium.launchPersistentContext('/tmp/lim' + Date.now(), { headless: true, channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
const H = HOST.replace(/\./g, '\\.');
await ctx.route(new RegExp(H + '/m\\.webm'), (r) => r.fulfill({ contentType: 'video/webm', body: MEDIA }));
await ctx.route(new RegExp(H + '/(?!m\\.webm)'), (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
const pg = await ctx.newPage(); await pg.goto('chrome://extensions'); await pg.waitForTimeout(400);
const id = await pg.evaluate(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id);
await pg.goto(`chrome-extension://${id}/manifest.json`);
const set = (max) => pg.evaluate(([mode, max]) => chrome.storage.local.set(mode === 'focus'
  ? { audio_leveler: true, audio_strength: 'light', audio_boost: '0', audio_auto_volume: true, audio_auto_max: String(max), audio_auto_min: '-12' }
  : { levelerSettings: { enabled: true, strength: 'light', boost: 0, autoVolume: true, autoMax: max, autoMin: -12 } }), [MODE, max]);
await set(6);
const p = await ctx.newPage(); await p.goto(`https://${HOST}/x`); await p.waitForFunction(() => window.ready);
await p.mouse.click(5, 5); await p.evaluate(() => { const v = document.getElementById('v'); v.muted = false; return v.play(); });
const auto = () => p.evaluate((P) => Number(document.documentElement.dataset[P + 'Auto']), PREFIX);
let peakAuto = -99; for (let i = 0; i < 24; i++) { await p.waitForTimeout(500); peakAuto = Math.max(peakAuto, await auto()); }
const capped = peakAuto <= 6.01;
// raise the limit: it may now go higher
await set(18); for (let i = 0; i < 10; i++) await p.waitForTimeout(500);
const raised = await auto();
// lower it again while above: must snap down at once (not drift at 1.5 dB/s)
await set(3); await p.waitForTimeout(400); const snapped = await auto();
console.log(`${LABEL}: limit +6 -> highest reached ${peakAuto.toFixed(1)} dB ${capped ? 'PASS' : 'FAIL'} | limit +18 -> ${raised.toFixed(1)} dB ${raised > 6.5 ? 'PASS' : 'FAIL'} | lowered to +3 -> ${snapped.toFixed(1)} dB within 0.4 s ${snapped <= 3.01 ? 'PASS' : 'FAIL'}`);
await ctx.close();
