// Auto volume diagnosis: (1) does the player's volume slider fool it? (3) does it carry over between streams?
import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const [, , EXT, HOST, PREFIX, LABEL, MODE] = process.argv;
const LOUD = readFileSync('/tmp/loud.webm'), QUIET = readFileSync('/tmp/quiet.webm');
const PAGE = `<html><body><video id="v" muted loop></video><script>localStorage.setItem('${PREFIX === 'ity' ? 'ity-audio-debug' : 'tvl-debug'}','1');
window.load=(f)=>fetch('/'+f).then(r=>r.blob()).then(b=>{const v=document.getElementById('v'); v.src=URL.createObjectURL(b); return v.play();});</script></body></html>`;
const store = MODE === 'focus' ? { audio_leveler: false, audio_strength: 'medium', audio_boost: '0', audio_auto_volume: true, audio_auto_max: '18', audio_auto_min: '-12' }
  : { levelerSettings: { enabled: false, strength: 'medium', boost: 0, autoVolume: true, autoMax: 18, autoMin: -12 } };
async function open() {
  const ctx = await chromium.launchPersistentContext('/tmp/ad' + Date.now() + Math.random(), { headless: true, channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const H = HOST.replace(/\./g, '\\.');
  await ctx.route(new RegExp(H + '/loud\\.webm'), (r) => r.fulfill({ contentType: 'video/webm', body: LOUD }));
  await ctx.route(new RegExp(H + '/quiet\\.webm'), (r) => r.fulfill({ contentType: 'video/webm', body: QUIET }));
  await ctx.route(new RegExp(H + '/(?!(loud|quiet)\\.webm)'), (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  const pg = await ctx.newPage(); await pg.goto('chrome://extensions'); await pg.waitForTimeout(400);
  const id = await pg.evaluate(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id);
  await pg.goto(`chrome-extension://${id}/manifest.json`); await pg.evaluate((s) => chrome.storage.local.set(s), store);
  const p = await ctx.newPage(); await p.goto(`https://${HOST}/x`); await p.mouse.click(5, 5);
  const auto = () => p.evaluate((P) => Number(document.documentElement.dataset[P + 'Auto']), PREFIX);
  return { ctx, p, auto };
}
// (1) a LOUD stream with the player volume turned down to 25%
{ const { ctx, p, auto } = await open();
  await p.evaluate(() => { const v = document.getElementById('v'); v.muted = false; v.volume = 0.25; return load('loud.webm'); });
  await p.waitForTimeout(9000); const a = await auto();
  console.log(`${LABEL} (1) loud stream, player volume 25%: auto volume ${a >= 0 ? '+' : ''}${a.toFixed(1)} dB  ${a > 4 ? '<-- BOOSTING a stream that is already loud' : 'ok'}`);
  await ctx.close(); }
// (2) a QUIET stream with the player turned down to 25% (should be boosted, up to the +18 dB limit)
{ const { ctx, p, auto } = await open();
  await p.evaluate(() => { const v = document.getElementById('v'); v.muted = false; v.volume = 0.25; return load('quiet.webm'); });
  await p.waitForTimeout(9000); const a = await auto();
  console.log(`${LABEL} (2) quiet stream, player volume 25%: auto volume ${a >= 0 ? '+' : ''}${a.toFixed(1)} dB  ${a < 10 ? '<-- NOT boosting a stream that needs it' : 'ok'}`);
  await ctx.close(); }
// (4) same streams at full player volume: the decision shouldn't depend on the player's volume
for (const f of ['loud', 'quiet']) { const { ctx, p, auto } = await open();
  await p.evaluate((f) => { const v = document.getElementById('v'); v.muted = false; v.volume = 1; return load(f + '.webm'); }, f);
  const tr = []; for (let i = 0; i < 36; i++) { await p.waitForTimeout(250); tr.push(await p.evaluate((P) => { const d = document.documentElement.dataset; return d[P + 'Raw'] + '/' + d[P + 'Loud']; }, PREFIX)); }
  const a = await auto();
  if (f === 'loud') console.log('   trace (raw/estimate):', tr.filter((x, i) => i % 3 === 0).join(' '));
  console.log(`${LABEL} (4) ${f} stream, player volume 100%: auto volume ${a >= 0 ? '+' : ''}${a.toFixed(1)} dB`);
  await ctx.close(); }
// (3) quiet stream, then the SAME player switches to a loud one (like changing channel on Twitch)
{ const { ctx, p, auto } = await open();
  await p.evaluate(() => { const v = document.getElementById('v'); v.muted = false; v.volume = 1; return load('quiet.webm'); });
  await p.waitForTimeout(9000); const onQuiet = await auto();
  await p.evaluate(() => load('loud.webm'));
  const track = []; for (let i = 0; i < 12; i++) { await p.waitForTimeout(500); track.push((await auto()).toFixed(1)); }
  console.log(`${LABEL} (3) after switching to the loud stream, every 0.5 s: ${track.join(', ')}`);
  const justAfter = Number(track[2]);
  console.log(`${LABEL} (3) after a quiet stream (+${onQuiet.toFixed(1)} dB), 1.5 s into a LOUD one: auto ${justAfter >= 0 ? '+' : ''}${justAfter.toFixed(1)} dB  ${justAfter > 4 ? '<-- loud stream starts boosted' : 'ok'}`);
  await ctx.close(); }
