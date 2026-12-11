// Show labeled content: opens the user menu invisibly, turns "Hide Labeled Content" off if it is on, reloads once.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const EXT = new URL('../dist', import.meta.url).pathname;
let pass = 0, fail = 0; const ok = (n, c, i = '') => { (c ? pass++ : fail++); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };
const PAGE = (kind) => `<html><body><header><button data-a-target="user-menu-toggle" aria-label="User Menu" aria-expanded="false" id="um">me</button></header><div id="root"></div>
<script>
// mock of the menu: Twitch keeps the choice on its side, so the mock keeps it in localStorage (survives reloads)
if (localStorage.getItem('hide') === null) localStorage.setItem('hide', 'on');
window.log = JSON.parse(localStorage.getItem('log') || '{"loads":0,"opens":0,"flips":0}'); window.log.loads++; save();
function save(){ localStorage.setItem('log', JSON.stringify(window.log)); }
const um = document.getElementById('um'); let pop = null;
function close(){ if (pop) pop.remove(); pop = null; um.setAttribute('aria-expanded','false'); }
um.addEventListener('click', () => { if (pop) { close(); return; } window.log.opens++; save(); um.setAttribute('aria-expanded','true');
  pop = document.createElement('div'); pop.setAttribute('data-popper-placement','bottom-end'); pop.style.cssText='position:absolute;right:0;top:30px;background:#222;color:#fff';
  pop.innerHTML = ${JSON.stringify(kind)} === 'loggedin' ? '<button>Settings</button><button>Log Out</button>' : '<div class="tw-toggle" data-a-target="dark-mode-toggle"><span>Dark Theme</span><input type="checkbox" role="switch" aria-checked="true" data-a-target="tw-toggle" id="dk"></div><button>Language</button><button id="lc"><div>Labeled Content</div></button><button>Log In</button>';
  document.body.append(pop);
  const lc = pop.querySelector('#lc'); if (lc) lc.addEventListener('click', () => { const on = localStorage.getItem('hide') === 'on';
    pop.innerHTML = '<div class="tw-toggle" data-a-target="dark-mode-toggle"><span>Dark Theme</span><input type="checkbox" role="switch" aria-checked="true" data-a-target="tw-toggle" id="dk"></div><div><b>Hide Labeled Content</b></div><div class="tw-toggle"><input class="tw-toggle__input" type="checkbox" role="switch" aria-checked="' + on + '" data-a-target="tw-toggle"><div class="tw-toggle__button"></div></div>';
    const i = pop.querySelector('[data-a-target="tw-toggle"]:not(#dk)'); i.addEventListener('click', () => { const n = i.getAttribute('aria-checked') !== 'true'; i.setAttribute('aria-checked', String(n)); localStorage.setItem('hide', n ? 'on' : 'off'); window.log.flips++; save(); }); }); });
</script></body></html>`;
let KIND = '';
const ctx = await chromium.launchPersistentContext('/tmp/lab' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
await ctx.route(/twitch\.tv/, (r) => r.fulfill({ contentType: 'text/html', body: PAGE(KIND) }));
const pg = await ctx.newPage(); await pg.goto('chrome://extensions'); await pg.waitForTimeout(400);
const id = await pg.evaluate(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id);
const pop = await ctx.newPage(); await pop.goto(`chrome-extension://${id}/popup.html`); await pop.waitForTimeout(500);
const set = (o) => pop.evaluate((o) => chrome.storage.local.clear().then(() => chrome.storage.local.set({ levelerSettings: o })), o);
const state = (p) => p.evaluate(() => ({ hide: localStorage.getItem('hide'), log: JSON.parse(localStorage.getItem('log') || '{}'), menuOpen: !!document.querySelector('[data-popper-placement]'), probe: document.documentElement.hasAttribute('tl-probe'), note: !!document.getElementById('tl-note') }));
// 1: on, setting on: flips once, reloads once
KIND = ''; await set({ showLabeled: true }); let p = await ctx.newPage(); await p.goto('https://www.twitch.tv/x');
await p.waitForTimeout(500);
let sawHidden = false; for (let i = 0; i < 40; i++) { const o = await p.evaluate(() => { const m = document.querySelector('[data-popper-placement]'); return m ? getComputedStyle(m).opacity : null; }).catch(() => null); if (o !== null) sawHidden ||= o === '0'; await p.waitForTimeout(150); }
await p.waitForTimeout(4000); let s = await state(p);
ok('Hide Labeled Content was turned off', s.hide === 'off' && s.log.flips === 1, JSON.stringify(s));
ok('page reloaded exactly once (2 loads), no second round of flipping', s.log.loads === 2 && s.log.flips === 1, JSON.stringify(s.log));
ok('the pop-up was invisible while it was used', sawHidden);
ok('menu closed and probe flag removed afterwards', !s.menuOpen && !s.probe, JSON.stringify(s));
// 2: another page the same day: nothing more happens
const opens = s.log.opens; await p.goto('https://www.twitch.tv/y'); await p.waitForTimeout(4000); s = await state(p);
ok('same day, next page: no menu opened, no reload', s.log.opens === opens && s.log.loads === 3 && s.log.flips === 1, JSON.stringify(s.log)); await p.close();
// 3: already off: switch on -> checks, does not flip or reload
await pop.evaluate(() => chrome.storage.local.clear()); await set({}); p = await ctx.newPage(); await p.goto('https://www.twitch.tv/x'); await p.waitForTimeout(300);
await p.evaluate(() => localStorage.setItem('hide', 'off')); const b3 = await state(p);
await set({ showLabeled: true }); await p.waitForTimeout(6000); s = await state(p);
ok('already off: menu checked once, nothing flipped, no reload', s.hide === 'off' && s.log.opens === b3.log.opens + 1 && s.log.flips === b3.log.flips && s.log.loads === b3.log.loads, JSON.stringify({ before: b3.log, after: s.log }));
// 4: switch turned off and on again re-checks at once; Twitch's side is on again (setting reset): flipped and reloaded
await set({}); await p.evaluate(() => { localStorage.setItem('hide', 'on'); localStorage.removeItem('tl-labeled-reload'); }); const b4 = await state(p); await set({ showLabeled: true }); await p.waitForTimeout(8000); s = await state(p);
ok('switch turned on again: re-checked, flipped, reloaded', s.hide === 'off' && s.log.flips === b4.log.flips + 1 && s.log.loads === b4.log.loads + 1, JSON.stringify({ before: b4.log, after: s.log })); await p.close();
// 5: setting off: never touched
await set({}); await pop.evaluate(() => chrome.storage.local.set({ levelerSettings: {} })); p = await ctx.newPage(); await p.goto('https://www.twitch.tv/x'); await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(4000); s = await state(p);
ok('setting off: the menu is never opened', s.log.opens === 0 && s.hide === 'on', JSON.stringify(s)); await p.close();
// 6: logged-in style menu (no Labeled Content entry): nothing happens, menu closed
KIND = 'loggedin'; await set({ showLabeled: true }); p = await ctx.newPage(); await p.goto('https://www.twitch.tv/x'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(7000); s = await state(p);
ok('menu without the entry: no flip, no reload, menu closed', s.log.flips === 0 && s.log.loads === 1 && !s.menuOpen && !s.probe, JSON.stringify(s)); await p.close();
// 7: manual button with the setting OFF: runs the steps and reports them
KIND = ''; await set({}); p = await ctx.newPage(); await p.goto('https://www.twitch.tv/x'); await p.evaluate(() => { localStorage.setItem('hide', 'on'); localStorage.removeItem('tl-labeled-reload'); }); await p.bringToFront(); await p.waitForTimeout(500);
const rep = await pop.evaluate(async () => { const tabs = await chrome.tabs.query({ url: 'https://www.twitch.tv/*' }); return await chrome.tabs.sendMessage(tabs[tabs.length - 1].id, { tlLabeledNow: true }); });
await p.waitForTimeout(3500); s = await state(p);
ok('manual run: reports steps and flips', /menu button found/.test(rep) && /switch now reads off/.test(rep) && s.hide === 'off', rep.slice(0, 300)); await p.close();
// 8: site data cleared on close (extension storage kept, recent check on record): checks again at once
KIND = ''; await set({ showLabeled: true }); p = await ctx.newPage(); await p.goto('https://www.twitch.tv/x'); await p.waitForTimeout(6000);
await p.evaluate(() => localStorage.clear()); const b8 = await state(p); await p.reload(); await p.waitForTimeout(6500); s = await state(p);
ok('site data cleared: re-checked and flipped despite the daily record', s.hide === 'off' && s.log.flips >= 1, JSON.stringify(s)); await p.close();
console.log(fail ? fail + ' FAILED' : 'ALL PASS'); await ctx.close(); process.exit(fail ? 1 : 0);
