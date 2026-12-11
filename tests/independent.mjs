// Each audio control works on its own: boost and auto volume with "even out" switched OFF; everything off = untouched.
import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const [, , EXT, HOST, PREFIX, LABEL, MODE] = process.argv;
let pass = 0, fail = 0; const ok = (n, c, i = '') => { (c ? pass++ : fail++); console.log(`${c ? 'PASS' : 'FAIL'}  ${LABEL}: ${n}${i ? '  — ' + i : ''}`); };
const toStore = (o) => MODE === 'focus'
  ? { audio_leveler: o.even, audio_strength: 'medium', audio_boost: String(o.boost), audio_auto_volume: o.auto, audio_auto_max: '18', audio_auto_min: '-12' }
  : { levelerSettings: { enabled: o.even, strength: 'medium', boost: o.boost, autoVolume: o.auto, autoMax: 18, autoMin: -12 } };
async function play(file, opts, ms) {
  const MEDIA = readFileSync(file);
  const PAGE = `<html><body><video id="v" muted loop></video><script>localStorage.setItem('${PREFIX === 'ity' ? 'ity-audio-debug' : 'tvl-debug'}','1');
fetch('/m.webm').then(r=>r.blob()).then(b=>{const v=document.getElementById('v'); v.src=URL.createObjectURL(b); window.ready=true;});</script></body></html>`;
  const ctx = await chromium.launchPersistentContext('/tmp/ind' + Date.now() + Math.random(), { headless: true, channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const H = HOST.replace(/\./g, '\\.');
  await ctx.route(new RegExp(H + '/m\\.webm'), (r) => r.fulfill({ contentType: 'video/webm', body: MEDIA }));
  await ctx.route(new RegExp(H + '/(?!m\\.webm)'), (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  const pg = await ctx.newPage(); await pg.goto('chrome://extensions'); await pg.waitForTimeout(400);
  const id = await pg.evaluate(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id);
  await pg.goto(`chrome-extension://${id}/manifest.json`); await pg.evaluate((s) => chrome.storage.local.set(s), toStore(opts));
  const p = await ctx.newPage(); await p.goto(`https://${HOST}/x`); await p.waitForFunction(() => window.ready);
  await p.mouse.click(5, 5); await p.evaluate(() => { const v = document.getElementById('v'); v.muted = false; return v.play(); });
  await p.waitForTimeout(ms);
  const r = await p.evaluate((P) => { const d = document.documentElement.dataset; return { state: d[P + 'State'] || null, out: Number(d[P + 'Out']), auto: Number(d[P + 'Auto']), peak: Number(d[P + 'Peak']) }; }, PREFIX);
  await ctx.close(); return r;
}
// the loud/quiet stream passes through at about -21.9 dB (loud) / -51.5 (quiet); quiet.webm at about -51.5
const none = await play('/tmp/loudquiet.webm', { even: false, auto: false, boost: 0 }, 1500);
ok('everything off: video left completely alone', !none.state, 'state ' + (none.state || 'not taken over'));
const boost = await play('/tmp/quiet.webm', { even: false, auto: false, boost: 12 }, 1500);
ok('boost alone (even-out OFF) turns it up', boost.state === 'on' && boost.out > -51.5 + 9, `quiet stream ${(-51.5).toFixed(1)} -> ${boost.out.toFixed(1)} dB`);
const cut = await play('/tmp/quiet.webm', { even: false, auto: false, boost: -12 }, 1500);
ok('reduce alone (even-out OFF) turns it down', cut.state === 'on' && cut.out < -51.5 - 9, `-51.5 -> ${cut.out.toFixed(1)} dB`);
const auto = await play('/tmp/quiet.webm', { even: false, auto: true, boost: 0 }, 9000);
ok('auto volume alone (even-out OFF) turns a quiet stream up', auto.state === 'on' && auto.auto > 5, `auto +${auto.auto.toFixed(1)} dB, output ${auto.out.toFixed(1)} dB`);
const loudBoost = await play('/tmp/loudquiet.webm', { even: false, auto: false, boost: 24 }, 2500);
ok('boost +24 alone still never clips (limiter applies without even-out)', loudBoost.peak <= -0.9, 'peak ' + loudBoost.peak.toFixed(1) + ' dB');
console.log(`${LABEL}: ${pass} passed, ${fail} failed`);
