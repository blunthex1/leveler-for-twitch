// 1.4.2: left bar Show / Collapse / Hide (and migration of the old switch), accept the mature warning, hide Recent Recaps.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { sanitize } from '../src/settings.js';
const EXT = new URL('../dist', import.meta.url).pathname;
let pass = 0, fail = 0; const ok = (n, c, i = '') => { (c ? pass++ : fail++); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };
ok('old hide.sidebar true becomes "hide"', sanitize({ hide: { sidebar: true } }).sidebar === 'hide');
ok('nothing set: show, mature off', sanitize(null).sidebar === 'show' && sanitize({}).autoMature === false);
ok('explicit choice kept', sanitize({ sidebar: 'collapse', hide: { sidebar: true } }).sidebar === 'collapse');
ok('bad value falls back to show', sanitize({ sidebar: 'x' }).sidebar === 'show');
const PAGE = (mode) => `<html><body><div id="side-nav" style="width:240px;height:60px"><button data-a-target="side-nav-arrow" aria-label="Collapse Side Nav" type="button">&lt;</button></div>
<main><section id="recaps" class="Layout-sc-x gIvyjz"><div><h2 class="tw-title">Recent Recaps</h2></div><div class="InjectLayout-sc preview-card-carousel" style="min-height:100px">cards</div></section>
<section id="live" class="Layout-sc-x"><div><h2 class="tw-title">Live channels</h2></div><div class="grid">streams</div></section><div id="host"></div></main>
<script>
const b=document.querySelector('[data-a-target=side-nav-arrow]'); window.presses=0; window.startClicks=0;
b.addEventListener('click',()=>{window.presses++; const open=/^Collapse/.test(b.getAttribute('aria-label')); b.setAttribute('aria-label',open?'Expand Side Nav':'Collapse Side Nav'); document.getElementById('side-nav').style.width=open?'50px':'240px';});
function gate(kind, stay){ const d=document.createElement('div'); d.id='gate';
  d.innerHTML = kind==='attr' ? '<div data-a-target="content-classification-gate-overlay"><p>This channel is intended for mature audiences.</p><button data-a-target="content-classification-gate-overlay-start-watching-button" id="go">Start Watching</button><button id="other">Not now</button></div>'
   : '<div class="content-classification-gate-overlay"><p>This channel is intended for mature audiences.</p><button id="go"><div>Start Watching</div></button><button id="other">Not now</button></div>';
  document.getElementById('host').append(d);
  d.querySelector('#go').addEventListener('click',()=>{window.startClicks++; if(!stay) d.remove();}); d.querySelector('#other').addEventListener('click',()=>{window.otherClicks=(window.otherClicks||0)+1;}); }
window.gate=gate; ${mode === 'attr' ? "setTimeout(()=>gate('attr',false),600);" : ''} ${mode === 'text' ? "setTimeout(()=>gate('text',false),600);" : ''} ${mode === 'stay' ? "setTimeout(()=>gate('attr',true),300);" : ''}
</script></body></html>`;
let MODE = '';
const ctx = await chromium.launchPersistentContext('/tmp/tms' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
await ctx.route(/twitch\.tv/, (r) => r.fulfill({ contentType: 'text/html', body: PAGE(MODE) }));
const pg = await ctx.newPage(); await pg.goto('chrome://extensions'); await pg.waitForTimeout(400);
const id = await pg.evaluate(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id);
const pop = await ctx.newPage(); await pop.goto(`chrome-extension://${id}/popup.html`); await pop.waitForTimeout(500);
const set = (o) => pop.evaluate((o) => chrome.storage.local.clear().then(() => chrome.storage.local.set({ levelerSettings: o })), o);
const open = async (mode) => { MODE = mode || ''; const p = await ctx.newPage(); await p.goto('https://www.twitch.tv/x'); return p; };
const info = (p) => p.evaluate(() => ({ presses: window.presses, label: document.querySelector('[data-a-target=side-nav-arrow]').getAttribute('aria-label'), w: Math.round(document.getElementById('side-nav').getBoundingClientRect().width), shown: getComputedStyle(document.getElementById('side-nav')).display !== 'none', start: window.startClicks || 0, other: window.otherClicks || 0, gate: !!document.getElementById('gate'), recaps: getComputedStyle(document.getElementById('recaps')).display, live: getComputedStyle(document.getElementById('live')).display }));
await set({ sidebar: 'collapse' }); let p = await open(); await p.waitForTimeout(1500); let s = await info(p);
ok('collapse: Twitch\'s arrow pressed once, bar narrow', s.presses === 1 && /^Expand/.test(s.label) && s.w === 50, JSON.stringify(s));
await p.evaluate(() => document.querySelector('[data-a-target=side-nav-arrow]').click()); await p.waitForTimeout(1500); s = await info(p);
ok('collapse: a bar you open yourself stays open', s.w === 240 && /^Collapse/.test(s.label), JSON.stringify(s)); await p.close();
await set({ sidebar: 'show' }); p = await open(); await p.waitForTimeout(1200); s = await info(p);
ok('show: left alone', s.presses === 0 && s.w === 240 && s.shown, JSON.stringify(s)); await p.close();
await set({ sidebar: 'hide' }); p = await open(); await p.waitForTimeout(1200); s = await info(p);
ok('hide: bar hidden, arrow not pressed', !s.shown && s.presses === 0, JSON.stringify(s)); await p.close();
await set({ hide: { sidebar: true } }); p = await open(); await p.waitForTimeout(1200); s = await info(p);
ok('old setting (hide.sidebar) still hides the bar after the update', !s.shown, JSON.stringify(s)); await p.close();
for (const kind of ['attr', 'text']) {
  await set({ autoMature: true }); p = await open(kind); await p.waitForTimeout(2500); s = await info(p);
  ok(`on (${kind} markup): "Start Watching" pressed, other button left alone`, s.start === 1 && !s.gate && s.other === 0, JSON.stringify(s));
  await p.evaluate((k) => window.gate(k, false), kind); await p.waitForTimeout(1200); s = await info(p);
  ok(`on (${kind} markup): the next stream's prompt is accepted too`, s.start === 2 && !s.gate, JSON.stringify(s)); await p.close();
}
await set({ autoMature: true }); p = await open('stay'); await p.waitForTimeout(5000); s = await info(p);
ok('on: a button that stays is pressed at most 3 times', s.start === 3 && s.other === 0 && s.gate, JSON.stringify(s)); await p.close();
await set({ autoMature: false }); p = await open('attr'); await p.waitForTimeout(2500); s = await info(p);
ok('off: the prompt is left alone', s.start === 0 && s.gate, JSON.stringify(s)); await p.close();
await set({ hide: { recaps: true } }); p = await open(); await p.waitForTimeout(1500); s = await info(p);
ok('recaps on: the Recent Recaps section is hidden, Live channels stays', s.recaps === 'none' && s.live !== 'none', JSON.stringify(s));
await pop.evaluate(() => chrome.storage.local.set({ levelerSettings: { hide: {} } })); await p.waitForTimeout(700); s = await info(p);
ok('recaps off again: shown again', s.recaps !== 'none', JSON.stringify(s)); await p.close();
await set({}); p = await open(); await p.waitForTimeout(1000); s = await info(p);
ok('recaps off by default', s.recaps !== 'none', JSON.stringify(s)); await p.close();
const ui = await pop.evaluate(() => ({ sel: [...document.querySelectorAll('#sidebar option')].map((o) => o.value).join(','), cb: !!document.getElementById('autoMature'), oldRow: !!document.querySelector('#hide input[data-k="sidebar"]'), recaps: !!document.querySelector('#hide input[data-k="recaps"]') }));
ok('popup: left bar choice, mature switch, recaps row, old hide row gone', ui.sel === 'show,collapse,hide' && ui.cb && !ui.oldRow && ui.recaps, JSON.stringify(ui));
console.log(fail ? fail + ' FAILED' : 'ALL PASS'); await ctx.close(); process.exit(fail ? 1 : 0);
