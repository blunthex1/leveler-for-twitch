// Language filter on category pages: opens "Language", ticks the chosen language once per tab, closes it.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const EXT = new URL('../dist', import.meta.url).pathname;
let fail = 0; const ok = (n, c, i = '') => { if (!c) fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };
const LANGS = ['English', 'Deutsch', 'Español', 'Français', '日本語'];
const PAGE = `<html><body><section id="browse-root-filter-sort-options"><div class="directory-header__filters"><button class="ScCoreButton tw-select-button" aria-haspopup="true" aria-expanded="false" id="lb"><div data-a-target="tw-core-button-label-text">Language</div></button></div></section>
<script>
const get = () => JSON.parse(localStorage.getItem('mock') || '[]'); const put = (a) => localStorage.setItem('mock', JSON.stringify(a));
window.opens = Number(localStorage.getItem('opens') || 0);
const lb = document.getElementById('lb'); let m = null;
function close(){ if (m) m.remove(); m = null; lb.setAttribute('aria-expanded','false'); }
lb.addEventListener('click', () => { if (m) { close(); return; } localStorage.setItem('opens', ++window.opens); lb.setAttribute('aria-expanded','true');
  m = document.createElement('div'); m.className = 'ReactModal__Content'; const pp = document.createElement('div'); pp.setAttribute('data-popper-placement','bottom-start'); pp.style.cssText='position:absolute;top:30px;background:#222;color:#fff'; m.append(pp);
  ${JSON.stringify(LANGS)}.forEach((n, k) => { const d = document.createElement('div'); d.className = 'tw-checkbox'; const i = document.createElement('input'); i.type='checkbox'; i.className='tw-checkbox__input'; i.setAttribute('data-a-target','tw-checkbox'); i.id='cb'+k; i.checked = get().includes(n);
    const l = document.createElement('label'); l.className='tw-checkbox__label'; l.htmlFor=i.id; l.innerHTML='<div>'+n+'</div>'; i.addEventListener('change', () => { const a = get().filter((x) => x !== n); if (i.checked) a.push(n); put(a); lb.firstChild.innerHTML = a.length ? 'Language<span>' + a.length + '</span>' : 'Language'; setTimeout(close, 50); }); d.append(i, l); pp.append(d); });
  document.body.append(m); });
</script></body></html>`;
const ctx = await chromium.launchPersistentContext('/tmp/lang' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
await ctx.route(/twitch\.tv/, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: PAGE }));
const pg = await ctx.newPage(); await pg.goto('chrome://extensions'); await pg.waitForTimeout(400);
const id = await pg.evaluate(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id);
const pop = await ctx.newPage(); await pop.goto(`chrome-extension://${id}/popup.html`); await pop.waitForTimeout(500);
const set = (o) => pop.evaluate((o) => chrome.storage.local.clear().then(() => chrome.storage.local.set({ levelerSettings: o })), o);
const st = (p) => p.evaluate(() => ({ sel: JSON.parse(localStorage.getItem('mock') || '[]'), opens: Number(localStorage.getItem('opens') || 0), open: !!document.querySelector('[data-popper-placement]'), probe: document.documentElement.hasAttribute('tl-probe'), mark: localStorage.getItem('tl-lang') }));
// 1: category page, Deutsch chosen: ticked, menu closed, remembered for this tab
await set({ languages: ['Deutsch'] }); let p = await ctx.newPage(); await p.goto('https://www.twitch.tv/directory/category/slots');
let sawHidden = false; for (let i = 0; i < 25; i++) { const o = await p.evaluate(() => { const m = document.querySelector('[data-popper-placement]'); return m ? getComputedStyle(m).opacity : null; }).catch(() => null); if (o !== null) sawHidden ||= o === '0'; await p.waitForTimeout(150); }
await p.waitForTimeout(1500); let s = await st(p);
ok('Deutsch ticked, menu closed, flag removed', s.sel.join() === 'Deutsch' && !s.open && !s.probe && s.mark === '["Deutsch"]', JSON.stringify(s)); ok('the list was invisible while used', sawHidden);
// 2: another category, same tab: nothing more
const o1 = s.opens; await p.evaluate(() => { history.pushState({}, '', '/directory/category/just-chatting'); document.body.append(document.createElement('i')); }); await p.waitForTimeout(2500); s = await st(p);
ok('next category: not opened again', s.opens === o1 && s.sel.join() === 'Deutsch', JSON.stringify(s));
// 3: change setting to English: Deutsch unticked, English ticked
await set({ languages: ['English'] }); await p.waitForTimeout(3500); s = await st(p);
ok('changed choice: only English stays ticked', s.sel.join() === 'English' && !s.open, JSON.stringify(s));
// 4: user's own pick is not overridden on the next page
await p.evaluate(() => localStorage.setItem('mock', JSON.stringify(['Español']))); const o4 = (await st(p)).opens; await p.evaluate(() => { history.pushState({}, '', '/directory/category/chess'); document.body.append(document.createElement('i')); }); await p.waitForTimeout(2500); s = await st(p);
ok('a hand-made choice is left alone', s.sel.join() === 'Español' && s.opens === o4, JSON.stringify(s)); await p.close();
// 5: not a category page: never touched
p = await ctx.newPage(); await p.goto('https://www.twitch.tv/somechannel'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000); s = await st(p); ok('channel page: nothing opened', s.opens === 0, JSON.stringify(s)); await p.close();
// 6: setting off: never touched
await set({}); p = await ctx.newPage(); await p.goto('https://www.twitch.tv/directory/category/slots'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000); s = await st(p); ok('setting off: nothing opened', s.opens === 0, JSON.stringify(s));
// 7: manual run with a language chosen reports steps
await p.evaluate(() => localStorage.clear()); await set({ languages: ['Français'] }); await p.waitForTimeout(5000); await p.evaluate(() => localStorage.clear()); await p.bringToFront();
const rep = await pop.evaluate(async () => { const t = await chrome.tabs.query({ url: 'https://www.twitch.tv/*' }); return await chrome.tabs.sendMessage(t[t.length - 1].id, { tlLangNow: true }); }); s = await st(p);
ok('manual run: steps reported, Français ticked', /language button found/.test(rep) && /ticked/.test(rep) && s.sel.includes('Français'), rep);
// 8: several languages at once; dropping one unticks only that one
await p.evaluate(() => localStorage.clear()); await set({ languages: ['English', 'Deutsch'] }); await p.reload(); await p.waitForTimeout(4500); s = await st(p);
ok('two languages ticked together', s.sel.slice().sort().join() === 'Deutsch,English' && !s.open, JSON.stringify(s));
await set({ languages: ['Deutsch', '日本語'] }); await p.waitForTimeout(4500); s = await st(p);
ok('English dropped, 日本語 added, Deutsch kept', s.sel.slice().sort().join() === 'Deutsch,日本語', JSON.stringify(s));
// 9: old single-language setting is read as a list of one
await set({ language: 'Español' }); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(4500); s = await st(p);
ok('old single setting still works', s.sel.join() === 'Español', JSON.stringify(s));
// 10: many quick changes in a row keep working (no stuck state, no attempt limit for successes)
const seqs = [['English'], ['Deutsch', 'English'], ['Español'], ['Français', 'English'], ['日本語'], ['English', 'Deutsch', 'Français']]; let allOk = true, last = '';
await set({}); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
for (const q of seqs) { await set({ languages: q }); await p.waitForTimeout(5000); s = await st(p); last = JSON.stringify([q, s.sel]); if (s.sel.slice().sort().join() !== q.slice().sort().join()) { allOk = false; break; } }
ok('six changes in a row all applied', allOk, last);
// 11: the whole list emptied: what the extension ticked is unticked
await p.evaluate(() => localStorage.clear()); await set({ languages: ['English'] }); await p.reload(); await p.waitForTimeout(4500);
const chg = (l) => pop.evaluate((l) => chrome.storage.local.get('levelerSettings').then((d) => chrome.storage.local.set({ levelerSettings: { ...d.levelerSettings, languages: l } })), l);
await chg(['English', 'Deutsch']); await p.waitForTimeout(5000); s = await st(p); const a1 = s.sel.slice().sort().join();
await chg(['Deutsch']); await p.waitForTimeout(5000); s = await st(p); const a2 = s.sel.slice().sort().join();
await chg([]); await p.waitForTimeout(5000); s = await st(p);
ok('English, +Deutsch, -English, -Deutsch: each step applied', a1 === 'Deutsch,English' && a2 === 'Deutsch' && s.sel.length === 0 && !s.open && !s.probe, JSON.stringify([a1, a2, s.sel]));
console.log(fail ? fail + ' FAILED' : 'ALL PASS'); await ctx.close(); process.exit(fail ? 1 : 0);
