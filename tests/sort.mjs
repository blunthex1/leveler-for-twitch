// 1.4.4: "Sort by" on category pages (button#browse-sort-drop-down + list), alone and together with the language filter.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { sanitize } from '../src/settings.js';
const EXT = new URL('../dist', import.meta.url).pathname;
let fail = 0; const ok = (n, c, i = '') => { if (!c) fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };
ok('settings: known sort kept, junk and missing become off', sanitize({ sort: 'Recently Started' }).sort === 'Recently Started' && sanitize({ sort: 'x' }).sort === '' && sanitize(null).sort === '');
const SORTS = ['Recommended For You', 'Viewers (High to Low)', 'Viewers (Low to High)', 'Recently Started'];
const PAGE = `<html><body><div id="bar"><button class="tw-select-button" aria-haspopup="true" aria-expanded="false" id="lb"><div data-a-target="tw-core-button-label-text">Language</div></button>
<button id="browse-sort-drop-down" aria-controls="browse-sort-drop-down-list" aria-haspopup="listbox" aria-expanded="false" role="combobox"><div>Recommended For You</div><div class="icon"></div></button></div>
<script>
window.sortOpens = 0; window.langOpens = 0; window.langSel = []; window.overlap = 0; let sw = null, lw = null;
const sb = document.getElementById('browse-sort-drop-down'), lb = document.getElementById('lb');
function closeS(){ if (sw) sw.remove(); sw = null; sb.setAttribute('aria-expanded','false'); }
function closeL(){ if (lw) lw.remove(); lw = null; lb.setAttribute('aria-expanded','false'); }
sb.addEventListener('click', () => { if (sw) { closeS(); return; } if (lw) window.overlap++; window.sortOpens++; sb.setAttribute('aria-expanded','true');
  sw = document.createElement('div'); sw.id = 'browse-sort-drop-down-list'; sw.setAttribute('role','listbox'); sw.style.cssText='position:absolute;top:40px;left:200px;background:#222;color:#fff';
  ${JSON.stringify(SORTS)}.forEach((n) => { const o = document.createElement('div'); o.setAttribute('role','option'); o.innerHTML = '<div class="x"><span>'+n+'</span></div>'; o.addEventListener('click', () => { sb.firstElementChild.textContent = n; closeS(); }); sw.append(o); }); document.body.append(sw); window.opSeen = getComputedStyle(sw).opacity; });
lb.addEventListener('click', () => { if (lw) { closeL(); return; } if (sw) window.overlap++; window.langOpens++; lb.setAttribute('aria-expanded','true');
  lw = document.createElement('div'); lw.setAttribute('data-popper-placement','bottom-start'); lw.style.cssText='position:absolute;top:40px;background:#222;color:#fff';
  ['English','Deutsch','Español'].forEach((n, k) => { const d = document.createElement('div'); const i = document.createElement('input'); i.type='checkbox'; i.className='tw-checkbox__input'; i.id='cb'+k; i.checked = window.langSel.includes(n); const l = document.createElement('label'); l.htmlFor=i.id; l.textContent=n;
    i.addEventListener('change', () => { window.langSel = window.langSel.filter((x) => x !== n); if (i.checked) window.langSel.push(n); lb.firstChild.innerHTML = 'Language' + (window.langSel.length ? '<span>'+window.langSel.length+'</span>' : ''); }); d.append(i, l); lw.append(d); }); document.body.append(lw); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeS(); closeL(); } });
window.nav = (path) => { sb.firstElementChild.textContent = 'Recommended For You'; history.pushState({}, '', path); document.body.append(document.createElement('i')); };
</script></body></html>`;
const ctx = await chromium.launchPersistentContext('/tmp/sort' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
await ctx.route(/twitch\.tv/, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: PAGE }));
const pg = await ctx.newPage(); await pg.goto('chrome://extensions'); await pg.waitForTimeout(400);
const id = await pg.evaluate(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id);
const pop = await ctx.newPage(); await pop.goto(`chrome-extension://${id}/popup.html`); await pop.waitForTimeout(500);
const set = (o) => pop.evaluate((o) => chrome.storage.local.clear().then(() => chrome.storage.local.set({ levelerSettings: o })), o);
const st = (p) => p.evaluate(() => ({ sort: document.querySelector('#browse-sort-drop-down').firstElementChild.textContent, so: window.sortOpens, lo: window.langOpens, lang: window.langSel.slice().sort(), open: !!document.getElementById('browse-sort-drop-down-list') || !!document.querySelector('[data-popper-placement]'), probe: document.documentElement.hasAttribute('tl-probe'), overlap: window.overlap }));
// 1
await set({ sort: 'Viewers (High to Low)' }); let p = await ctx.newPage(); await p.goto('https://www.twitch.tv/directory/category/slots');
await p.waitForTimeout(2500); const hid = (await p.evaluate(() => window.opSeen)) === '0'; let s = await st(p);
ok('sort picked, list closed, flag removed', s.sort === 'Viewers (High to Low)' && !s.open && !s.probe, JSON.stringify(s)); ok('the list was invisible while used', hid, 'opacity seen: ' + (await p.evaluate(() => window.opSeen)));
// 2 new page (Twitch resets it): picked again; same page: not touched again
await p.evaluate(() => window.nav('/directory/category/chess')); await p.waitForTimeout(3500); s = await st(p); ok('next category page: picked again', s.sort === 'Viewers (High to Low)', JSON.stringify(s));
// 3 hand change on the same page is kept
await p.evaluate(() => { document.querySelector('#browse-sort-drop-down').firstElementChild.textContent = 'Recently Started'; document.body.append(document.createElement('i')); }); await p.waitForTimeout(2500); s = await st(p); ok('a change made by hand is left alone', s.sort === 'Recently Started', JSON.stringify(s));
// 4 changed setting applies to the open page
await set({ sort: 'Viewers (Low to High)' }); await p.waitForTimeout(3500); s = await st(p); ok('changed setting applies at once', s.sort === 'Viewers (Low to High)', JSON.stringify(s));
// 5 already the wanted sort: nothing opened
const so5 = s.so; await set({ sort: 'Viewers (Low to High)' }); await p.waitForTimeout(2500); s = await st(p); ok('already the wanted sort: list not opened again', s.so === so5, JSON.stringify(s)); await p.close();
// 6 default sort wanted and already shown: never opened
await set({ sort: 'Recommended For You' }); p = await ctx.newPage(); await p.goto('https://www.twitch.tv/directory/category/slots'); await p.waitForTimeout(3000); s = await st(p); ok('wanted sort already showing: nothing opened', s.so === 0, JSON.stringify(s)); await p.close();
// 7 off / other page
await set({}); p = await ctx.newPage(); await p.goto('https://www.twitch.tv/directory/category/slots'); await p.waitForTimeout(3000); s = await st(p); ok('setting off: nothing opened', s.so === 0, JSON.stringify(s)); await p.close();
await set({ sort: 'Recently Started' }); p = await ctx.newPage(); await p.goto('https://www.twitch.tv/somechannel'); await p.waitForTimeout(3000); s = await st(p); ok('channel page: nothing opened', s.so === 0, JSON.stringify(s)); await p.close();
// 8 manual run
p = await ctx.newPage(); await p.goto('https://www.twitch.tv/directory/category/slots'); await p.waitForTimeout(4000); await p.evaluate(() => window.nav('/directory/category/x2')); await set({}); await set({ sort: 'Recently Started' }); await p.bringToFront();
const rep = await pop.evaluate(async () => { const t = await chrome.tabs.query({ url: 'https://www.twitch.tv/*' }); return await chrome.tabs.sendMessage(t[t.length - 1].id, { tlSortNow: true }); }); s = await st(p);
ok('manual run reports the steps', /sort button found/.test(rep) && (/selected "Recently Started"/.test(rep) || /already/.test(rep)) && s.sort === 'Recently Started', rep); await p.close();
// 8b the main /directory page (and with a trailing slash)
await set({ sort: 'Viewers (High to Low)' }); for (const path of ['/directory', '/directory/']) { p = await ctx.newPage(); await p.goto('https://www.twitch.tv' + path); await p.waitForTimeout(3500); s = await st(p); ok('sort applied on ' + path, s.sort === 'Viewers (High to Low)', JSON.stringify(s)); await p.close(); }
p = await ctx.newPage(); await p.goto('https://www.twitch.tv/directory/following'); await p.waitForTimeout(3000); s = await st(p); ok('/directory/following: not touched', s.so === 0, JSON.stringify(s)); await p.close();
// 9 together with the language filter: both applied, never two lists open at once
await set({ sort: 'Viewers (High to Low)', languages: ['Deutsch', 'English'] }); p = await ctx.newPage(); await p.goto('https://www.twitch.tv/directory/category/slots'); await p.waitForTimeout(9000); s = await st(p);
ok('sort and languages both applied, one list at a time', s.sort === 'Viewers (High to Low)' && s.lang.join() === 'Deutsch,English' && !s.open && s.overlap === 0 && !s.probe, JSON.stringify(s));
console.log(fail ? fail + ' FAILED' : 'ALL PASS'); await ctx.close(); process.exit(fail ? 1 : 0);
