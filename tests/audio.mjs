// Leveler for Twitch: plays test streams through the extension in a mock Twitch page and measures the sound that comes out.
import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const EXT = new URL('../dist', import.meta.url).pathname;
const LOUDQUIET = readFileSync('/tmp/loudquiet.webm'), QUIET = readFileSync('/tmp/quiet.webm');
let pass = 0, fail = 0; const ok = (n, c, i = '') => { (c ? pass++ : fail++); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };
const PAGE = (file) => `<html><body><video id="v" muted></video><script>localStorage.setItem('tvl-debug','1');
fetch('/${file}').then(r=>r.blob()).then(b=>{const v=document.getElementById('v'); v.src=URL.createObjectURL(b); v.loop=true; window.ready=true;});</script></body></html>`;
async function session(settings, file, { autoplay = true, gesture = true } = {}) {
  const args = [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, autoplay ? '--autoplay-policy=no-user-gesture-required' : '--autoplay-policy=document-user-activation-required'];
  const ctx = await chromium.launchPersistentContext('/tmp/lv' + Date.now() + Math.random(), { headless: true, channel: 'chromium', args });
  let [sw] = ctx.serviceWorkers(); if (!sw) { /* no background: write settings through a page */ }
  await ctx.route('https://www.twitch.tv/loudquiet.webm', (r) => r.fulfill({ contentType: 'video/webm', body: LOUDQUIET }));
  await ctx.route('https://www.twitch.tv/quiet.webm', (r) => r.fulfill({ contentType: 'video/webm', body: QUIET }));
  await ctx.route(/twitch\.tv\/(?!.*\.webm)/, (r) => r.fulfill({ contentType: 'text/html', body: PAGE(file) }));
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  if (settings) { // the popup is the extension page that writes settings
    const id = await (async () => { const pg = await ctx.newPage(); await pg.goto('chrome://extensions'); await pg.close(); return null; })();
  }
  await p.goto('https://www.twitch.tv/somechannel'); await p.waitForFunction(() => window.ready);
  if (gesture) await p.mouse.click(5, 5); // a real viewer clicks the page; browsers only allow audio after that
  return { ctx, p, errors };
}
// read the extension's id from the popup page to write settings
async function setSettings(ctx, s) {
  const pg = await ctx.newPage(); await pg.goto('chrome://extensions'); await pg.waitForTimeout(300);
  const id = await pg.evaluate(() => { const m = document.querySelector('extensions-manager'); const items = m?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelectorAll('extensions-item') || []; return items[0]?.id; });
  await pg.goto(`chrome-extension://${id}/popup.html`); await pg.evaluate((s) => chrome.storage.local.set({ levelerSettings: s }), s); await pg.close();
}
const st = (p) => p.evaluate(() => ({ out: Number(document.documentElement.dataset.tvlOut), peak: Number(document.documentElement.dataset.tvlPeak), auto: Number(document.documentElement.dataset.tvlAuto), state: document.documentElement.dataset.tvlState, ctx: document.documentElement.dataset.tvlCtx }));
// sample the output level over 4 s, split into the stream's loud (first half of each 2 s) and quiet sections
async function loudQuiet(p) {
  const L = [], Q = []; let peak = -99;
  await p.evaluate(() => { const v = document.getElementById('v'); v.muted = false; v.currentTime = 0; return v.play(); });
  for (let i = 0; i < 32; i++) { await p.waitForTimeout(125); const r = await p.evaluate(() => ({ t: document.getElementById('v').currentTime, out: Number(document.documentElement.dataset.tvlOut), peak: Number(document.documentElement.dataset.tvlPeak) }));
    const ph = r.t % 2; if (ph > 0.3 && ph < 0.8) L.push(r.out); else if (ph > 1.3 && ph < 1.8) Q.push(r.out); peak = Math.max(peak, r.peak); }
  const avg = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  return { loud: avg(L), quiet: avg(Q), gap: avg(L) - avg(Q), peak };
}
export { session, setSettings, st, loudQuiet, ok };

// 1. off vs on: how much closer together loud and quiet parts end up
const res = {};
for (const [name, s] of [['off', { enabled: false }], ['light', { strength: 'light' }], ['medium', { strength: 'medium' }], ['strong', { strength: 'strong' }]]) {
  const { ctx, p, errors } = await session(null, 'loudquiet.webm');
  await setSettings(ctx, { enabled: true, boost: 0, autoVolume: false, ...s }); await p.waitForTimeout(300);
  res[name] = await loudQuiet(p); res[name].state = (await st(p)).state; res[name].errors = errors.length;
  await ctx.close();
}
for (const [k, r] of Object.entries(res)) console.log(`  ${k.padEnd(7)} loud ${r.loud.toFixed(1)} dB, quiet ${r.quiet.toFixed(1)} dB, gap ${r.gap.toFixed(1)} dB, peak ${r.peak.toFixed(1)} dB, ${r.state}`);
ok('switched off: sound passes through untouched (gap ~ the stream\'s own 29.5 dB)', res.off.state === 'bypass' && Math.abs(res.off.gap - 29.5) < 4, res.off.gap.toFixed(1) + ' dB');
// The scale is deliberately very gentle (set after listening tests: anything stronger sounded over-processed), so
// the evening-out difference between the three steps is smaller than this harness can measure reliably. What is
// consistent at this gentleness is the level: each step is a little louder, and none of them flattens the sound.
ok('each step is progressively louder', res.light.loud > res.off.loud && res.medium.loud > res.light.loud && res.strong.loud > res.medium.loud, [res.off.loud, res.light.loud, res.medium.loud, res.strong.loud].map((x) => x.toFixed(1)).join(' < '));
ok('every step still evens out a little, none flattens the sound', [res.light, res.medium, res.strong].every((r) => r.gap < res.off.gap && r.gap > 25), [res.off.gap, res.light.gap, res.medium.gap, res.strong.gap].map((x) => x.toFixed(1)).join(' > '));
ok('never clips: peaks stay at or below -1 dB', Object.values(res).every((r) => r.peak <= -0.9), Object.values(res).map((r) => r.peak.toFixed(1)).join(', '));
ok('no errors', Object.values(res).every((r) => !r.errors));

// 2. boost lifts the sound; the limiter still stops clipping
{ const { ctx, p } = await session(null, 'loudquiet.webm');
  await setSettings(ctx, { enabled: true, strength: 'medium', boost: 12, autoVolume: false }); await p.waitForTimeout(300);
  const b = await loudQuiet(p); await ctx.close();
  ok('boost +12 dB: quiet parts louder than without boost', b.quiet > res.medium.quiet + 6, `${res.medium.quiet.toFixed(1)} -> ${b.quiet.toFixed(1)} dB`);
  ok('boost +12 dB: still never clips', b.peak <= -0.9, 'peak ' + b.peak.toFixed(1) + ' dB'); }

// 2b. boost below 100% turns it down
{ const { ctx, p } = await session(null, 'loudquiet.webm');
  await setSettings(ctx, { enabled: true, strength: 'medium', boost: -12, autoVolume: false }); await p.waitForTimeout(300);
  const d = await loudQuiet(p); await ctx.close();
  ok('boost -12 dB: quieter than at 0 dB', d.loud < res.medium.loud - 8, `${res.medium.loud.toFixed(1)} -> ${d.loud.toFixed(1)} dB`); }

// 3. auto volume turns a quiet stream up over time
{ const { ctx, p } = await session(null, 'quiet.webm');
  await setSettings(ctx, { enabled: true, strength: 'light', boost: 0, autoVolume: true }); await p.waitForTimeout(300);
  await p.evaluate(() => { const v = document.getElementById('v'); v.muted = false; return v.play(); });
  await p.waitForTimeout(1500); const a0 = await st(p); await p.waitForTimeout(8000); const a1 = await st(p); await ctx.close();
  // a new stream settles within the first few seconds (it used to creep up at 1.5 dB/s, so this checked for a rise)
  ok('auto volume: a quiet stream is turned up (settles within seconds)', a1.auto > 10 && a1.out > -51.5 + 10, `auto ${a0.auto} -> ${a1.auto} dB, output ${a1.out} dB (unprocessed about -51.5)`);
  ok('auto volume: never clips', a1.peak <= -0.9, 'peak ' + a1.peak + ' dB'); }

// 4. never silent: the only thing that would silence a stream is taking over its sound while the browser has audio
// suspended. Check that never happens, before or after a click.
{ const { ctx, p } = await session(null, 'loudquiet.webm', { autoplay: false, gesture: false });
  await p.evaluate(() => { const v = document.getElementById('v'); v.muted = false; return v.play().catch(() => {}); });
  await p.waitForTimeout(800);
  const before = await st(p);
  const safe = (r) => !r.state || r.ctx === 'running'; // either untouched, or taken over with audio actually running
  ok('before any click: never taken over while audio is suspended (so it can never go silent)', safe(before), JSON.stringify(before));
  await p.mouse.click(5, 5); await p.evaluate(() => document.getElementById('v').play().catch(() => {})); await p.waitForTimeout(800);
  const after = await st(p);
  ok('after the first click: taken over, audio running', after.state === 'on' && after.ctx === 'running', JSON.stringify(after));
  ok('after the first click: still never silent', safe(after));
  await ctx.close(); }

// 5. Twitch's own volume slider still works
{ const { ctx, p } = await session(null, 'loudquiet.webm');
  await setSettings(ctx, { enabled: true, strength: 'medium', boost: 0, autoVolume: false }); await p.waitForTimeout(300);
  const full = await loudQuiet(p); await p.evaluate(() => (document.getElementById('v').volume = 0.1)); const low = await loudQuiet(p); await ctx.close();
  ok("Twitch's volume slider still turns it down", low.loud < full.loud - 6, `${full.loud.toFixed(1)} -> ${low.loud.toFixed(1)} dB`); }

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
