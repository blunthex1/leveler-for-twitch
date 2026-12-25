// Bugs found in the December 2026 review (each check failed on the 1.4.6 build before the fixes): your own mute, the left bar you opened, choices changed
// while a list is being used, the user menu opened on every page, theatre mode in other languages, a Kick settings file, tabs while searching.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const EXT = new URL('../dist', import.meta.url).pathname;
let fail = 0; const ok = (n, c, i = '') => { if (!c) fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CLIP = readFileSync('/tmp/q.webm');
let n = 0;
async function session(body, args = []) {
  const ctx = await chromium.launchPersistentContext('/tmp/tbr' + Date.now() + '-' + n++, { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, ...args] });
  await ctx.route(/twitch\.tv\/(?!m\.webm)/, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body }));
  await ctx.route(/twitch\.tv\/m\.webm/, (r) => r.fulfill({ contentType: 'video/webm', body: CLIP }));
  const pg = await ctx.newPage(); await pg.goto('chrome://extensions'); let id = null;
  for (let i = 0; i < 30 && !id; i++) { await sleep(200); id = await pg.evaluate(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id ?? null); }
  const pop = await ctx.newPage(); await pop.goto(`chrome-extension://${id}/popup.html`); await sleep(400);
  const get = () => pop.evaluate(() => chrome.storage.local.get('levelerSettings').then((d) => d.levelerSettings || {}));
  const set = (o) => pop.evaluate((o) => chrome.storage.local.set({ levelerSettings: o }), o);
  return { ctx, pop, get, set, patch: async (o) => set({ ...(await get()), ...o }) };
}
const SOUND = ['--autoplay-policy=no-user-gesture-required'];

async function mute() {
  const t = await session(`<html><body><input id="chat"><div data-a-target="video-player"><video id="v" src="/m.webm" autoplay loop width="300"></video></div><button data-a-target="player-mute-unmute-button" aria-label="Mute (m)" id="m" style="width:80px;height:40px">M</button><script>
const v = document.getElementById('v'), m = document.getElementById('m'), flip = () => { v.muted = !v.muted; m.setAttribute('aria-label', v.muted ? 'Unmute (m)' : 'Mute (m)'); };
m.addEventListener('click', flip); addEventListener('keydown', (e) => { if (e.key === 'm' && e.target.id !== 'chat') flip(); });
window.siteMutes = () => { v.muted = true; m.setAttribute('aria-label', 'Unmute (m)'); };
setInterval(() => document.body.append(document.createElement('i')), 500);
</script></body></html>`, SOUND);
  await t.set({ autoUnmute: true }); const muted = (p) => p.evaluate(() => document.getElementById('v').muted);
  let p = await t.ctx.newPage(); await p.goto('https://www.twitch.tv/x'); await sleep(3000); await p.click('#m'); await sleep(4000);
  ok('auto unmute: a mute you press yourself on a stream that started with sound stays', await muted(p)); await p.close();
  p = await t.ctx.newPage(); await p.goto('https://www.twitch.tv/y'); await sleep(3000); await p.keyboard.press('m'); await sleep(4000);
  ok('auto unmute: so does a mute with the "m" key', await muted(p)); await p.close();
  p = await t.ctx.newPage(); await p.goto('https://www.twitch.tv/z'); await sleep(2500); await p.focus('#chat'); await p.keyboard.type('mmm'); await p.evaluate(() => siteMutes()); await sleep(4000);
  ok('auto unmute: "m" typed in chat is not your mute, a mute by Twitch itself is still undone', !(await muted(p))); await p.close();
  await t.ctx.close();
}
async function bar() {
  const t = await session(`<html><body><div id="side-nav"><button data-a-target="side-nav-arrow" aria-label="Collapse Side Nav" style="width:80px;height:40px">&lt;</button></div><script>const b = document.querySelector('button'); b.addEventListener('click', () => b.setAttribute('aria-label', /^Collapse/.test(b.getAttribute('aria-label')) ? 'Expand Side Nav' : 'Collapse Side Nav'));</script></body></html>`);
  await t.set({ sidebar: 'collapse' }); const p = await t.ctx.newPage(); await p.goto('https://www.twitch.tv/x'); const open = () => p.evaluate(() => /^Collapse/.test(document.querySelector('button').getAttribute('aria-label')));
  await sleep(1500); ok('left bar: collapsed on load', !(await open()));
  await p.click('button'); await sleep(1500); await t.patch({ boost: 3 }); await sleep(1500); ok('left bar: opened by hand, then another setting changed: stays open', await open());
  await t.patch({ sidebar: 'show' }); await t.patch({ sidebar: 'collapse' }); await sleep(1500); ok('left bar: choosing Collapse again applies to the open page', !(await open()));
  await t.ctx.close();
}
async function language() {
  const t = await session(`<html><body><button class="tw-select-button" aria-haspopup="true" aria-expanded="false" id="lb"><div data-a-target="tw-core-button-label-text">Language</div></button><script>
const get = () => JSON.parse(localStorage.getItem('mock') || '[]'), put = (a) => localStorage.setItem('mock', JSON.stringify(a)); const lb = document.getElementById('lb'); let m = null;
lb.addEventListener('click', () => { if (m) { m.remove(); m = null; lb.setAttribute('aria-expanded', 'false'); return; } lb.setAttribute('aria-expanded', 'true'); m = document.createElement('div');
 ['English', 'Deutsch', 'Español'].forEach((n, k) => { const i = document.createElement('input'); i.type = 'checkbox'; i.className = 'tw-checkbox__input'; i.id = 'cb' + k; i.checked = get().includes(n); const l = document.createElement('label'); l.htmlFor = i.id; l.textContent = n; i.addEventListener('change', () => { const a = get().filter((x) => x !== n); if (i.checked) a.push(n); put(a); }); m.append(i, l); }); document.body.append(m); });
</script></body></html>`);
  for (const gap of [700, 1000]) {
    await t.set({}); const p = await t.ctx.newPage(); await p.goto('https://www.twitch.tv/directory/category/slots'); await p.evaluate(() => localStorage.clear()); await p.reload(); await sleep(500);
    await t.set({ languages: ['English'] }); await sleep(gap); await t.set({ languages: ['English', 'Deutsch'] }); await sleep(5000);
    const got = await p.evaluate(() => localStorage.getItem('mock')); ok(`languages: a second one ticked ${gap} ms after the first is picked too`, got === '["English","Deutsch"]', got); await p.close();
  }
  await t.ctx.close();
}
async function sort() {
  const t = await session(`<html><body><button id="browse-sort-drop-down" aria-expanded="false"><div>Recommended For You</div></button><script>
const sb = document.getElementById('browse-sort-drop-down'); let sw = null; const shut = () => { if (sw) sw.remove(); sw = null; sb.setAttribute('aria-expanded', 'false'); };
sb.addEventListener('click', () => { if (sw) return shut(); sb.setAttribute('aria-expanded', 'true'); sw = document.createElement('div'); sw.id = 'browse-sort-drop-down-list'; document.body.append(sw);
 setTimeout(() => { if (sw) for (const n of ['Recommended For You', 'Viewers (High to Low)', 'Viewers (Low to High)', 'Recently Started']) { const o = document.createElement('div'); o.setAttribute('role', 'option'); o.textContent = n; o.addEventListener('click', () => { shut(); setTimeout(() => { sb.firstElementChild.textContent = n; }, 500); }); sw.append(o); } }, 400); });
</script></body></html>`);
  const p = await t.ctx.newPage(); await p.goto('https://www.twitch.tv/directory/category/slots'); await sleep(500);
  await t.set({ sort: 'Viewers (High to Low)' }); await sleep(900); await t.set({ sort: 'Recently Started' }); await sleep(7000);
  const got = await p.evaluate(() => document.getElementById('browse-sort-drop-down').textContent); ok('sort: a choice changed while the first one is being picked wins', got === 'Recently Started', got); await t.ctx.close();
}
async function labeled() {
  const t = await session(`<html><body><button data-a-target="user-menu-toggle" aria-expanded="false" id="um">me</button><script>
const um = document.getElementById('um'); let pop = null;
um.addEventListener('click', () => { if (pop) { pop.remove(); pop = null; um.setAttribute('aria-expanded', 'false'); return; } localStorage.setItem('opens', Number(localStorage.getItem('opens') || 0) + 1); um.setAttribute('aria-expanded', 'true'); pop = document.createElement('div'); pop.innerHTML = '<button>Settings</button><button>Log Out</button>'; document.body.append(pop); });
</script></body></html>`);
  await t.set({ showLabeled: true }); const p = await t.ctx.newPage(); const seen = [];
  for (const path of ['/a', '/b']) { await p.goto('https://www.twitch.tv' + path); await sleep(6500); seen.push(await p.evaluate(() => Number(localStorage.getItem('opens') || 0))); }
  ok('labeled content: a menu without that entry is opened once, not on every page', seen[0] === 1 && seen[1] === 1, seen.join(', ')); await t.ctx.close();
}
async function theatre(a, b, label) {
  const t = await session(`<html><body><div data-a-target="video-player"><video src="/m.webm" preload="auto" muted autoplay loop></video></div><button data-a-target="player-theatre-mode-button" aria-label="${a}">T</button><script>window.n = 0; const L = ${JSON.stringify([a, b])}, b = document.querySelector('button'); b.addEventListener('click', () => { n++; b.setAttribute('aria-label', L[n % 2]); });</script></body></html>`);
  await t.set({ autoTheatre: true }); const p = await t.ctx.newPage(); await p.goto('https://www.twitch.tv/x'); await sleep(9000);
  const got = await p.evaluate(() => window.n); ok(`theatre mode: ${label}`, got === 1, `switched ${got} time(s)`); await t.ctx.close();
}
async function popup() {
  const t = await session('<html></html>');
  const file = (o) => t.pop.locator('#file').setInputFiles({ name: 's.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(o)) });
  await t.set({ boost: 3, sort: 'Recently Started' }); await t.pop.reload(); await sleep(400);
  await file({ leveler: 1, app: 'kick', settings: { boost: 0, sort: 'Featured' } }); await sleep(400); let s = await t.get();
  ok('import: a Leveler for Kick file is refused and changes nothing', s.boost === 3 && s.sort === 'Recently Started' && /Could not import/.test(await t.pop.textContent('#msg')), JSON.stringify({ boost: s.boost, sort: s.sort }));
  await file({ leveler: 1, settings: { boost: 5 } }); await sleep(400); s = await t.get(); ok('import: a file of this extension still works', s.boost === 5);
  const shown = () => t.pop.evaluate(() => [...document.querySelectorAll('.row, .hrow')].filter((r) => r.getClientRects().length > 0).length);
  await t.pop.click('#tabs button[data-tab="hide"]'); const normal = await shown(); await t.pop.fill('#q', 'boost'); await t.pop.click('#tabs button[data-tab="hide"]'); const after = await shown();
  ok('popup: clicking a tab while searching shows the whole tab', normal > 1 && after === normal && (await t.pop.inputValue('#q')) === '', `${after} of ${normal} rows`);
  await t.ctx.close();
}
const jobs = [mute, language, () => theatre('Kinomodus (Alt+T)', 'Kinomodus beenden (Alt+T)', 'German button text: entered once, not in and out'), labeled, () => theatre('Theatre Mode (alt+t)', 'Exit Theatre Mode (alt+t)', 'English: entered once'), sort, bar, popup];
await Promise.all([0, 1].map(async () => { while (jobs.length) { const j = jobs.shift(); try { await j(); } catch (e) { ok('no error', false, e && e.message); } } }));
console.log(fail ? fail + ' FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
