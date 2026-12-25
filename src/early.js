// Runs at document_start: marks <html> with tl-<key> attributes for hidden items (CSS does the hiding), sets the
// stream quality Twitch starts with, enters theatre mode, unmutes, and hides tip pop-ups. Nothing leaves the page.
import { HIDE, KEY, sanitize } from './settings.js';
import { homeStopper } from './home.js';
const root = document.documentElement;
let S = sanitize(null);
let prevLabeled = false, applied = false;
const now = () => Date.now();
const stopHome = homeStopper('[data-a-target="front-page-carousel"]');

// ---- Volume to 100%: Twitch keeps the player volume in site data ("volume", a number from 0 to 1) and reads it when the player starts.
// Writing 1 there at page start makes the player itself start at 100% (its slider shows it too); nothing touches the playing video.
// What was there before is kept in "tl-volume-prev" and put back when the setting is switched off (an empty note means there was nothing). Applies when a page loads. ----
const VOLKEY = 'volume', VOLPREV = 'tl-volume-prev';
function volumeStart(on) {
  try {
    const cur = localStorage.getItem(VOLKEY), prev = localStorage.getItem(VOLPREV);
    if (on) {
      if (cur !== '1') { if (prev === null) localStorage.setItem(VOLPREV, cur === null ? '' : cur); localStorage.setItem(VOLKEY, '1'); }
    } else if (prev !== null) {
      localStorage.removeItem(VOLPREV);
      if (cur === '1') { if (prev === '') localStorage.removeItem(VOLKEY); else localStorage.setItem(VOLKEY, prev); }
    }
  } catch {}
}

let ready = false; // the saved settings have been read (until then S is the empty default, which must not look like "language filter turned off")
function apply(s) {
  if (!ready || s.sidebar !== S.sidebar) { sb.done = false; sb.tries = 0; sb.start = now(); } // a changed choice applies to the page that is open (any other setting leaves a bar you opened yourself alone)
  S = s; ready = true;
  volumeStart(s.fullVolume);
  for (const k of Object.keys(HIDE)) { if (s.hide[k]) root.setAttribute('tl-' + k, ''); else root.removeAttribute('tl-' + k); }
  if (s.sidebar === 'hide') root.setAttribute('tl-sidebar', ''); else root.removeAttribute('tl-sidebar'); // CSS hides the whole bar
  langSoon(true); sortSoon(true); collapseSoon(); matureSoon(); recapSoon();
  labeledCheck(applied && s.showLabeled && !prevLabeled); prevLabeled = s.showLabeled; applied = true; // turning the switch on (not just loading a page with it on) checks right away
  quality(s.quality);
  stopHome(!!s.hide.homeCarousel);
  for (const k of ['tips', 'recaps', 'leaderboard']) if (!s.hide[k]) for (const e of document.querySelectorAll('[tl-gone="' + k + '"]')) e.removeAttribute('tl-gone'); // each switch only un-hides what it hid
  schedule();
}
chrome.storage.local.get(KEY).then((d) => apply(sanitize(d[KEY])));
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch[KEY]) apply(sanitize(ch[KEY].newValue)); });

// Twitch's player reads 'video-quality' when it starts and picks the nearest quality if the stream lacks the one asked
// for. Switching back to Auto removes the value only if this extension wrote it, so a choice made in Twitch itself stays.
function quality(q) {
  try {
    const mine = localStorage.getItem('tl-quality-set') === '1';
    if (q !== 'auto') {
      const v = JSON.stringify({ default: q });
      if (localStorage.getItem('video-quality') !== v) localStorage.setItem('video-quality', v);
      localStorage.setItem('tl-quality-set', '1');
    } else if (mine) { localStorage.removeItem('video-quality'); localStorage.removeItem('tl-quality-set'); }
  } catch {}
}

// ---- left bar: collapse it with Twitch's own collapse arrow (once per page load, so a bar you open yourself stays open) ----
const sb = { done: false, tries: 0, start: 0, q: false };
// the arrow at the top of the left bar (<button data-a-target="side-nav-arrow" aria-label="Collapse Side Nav">, seen in DevTools);
// its label says "Collapse ..." while the bar is open and "Expand ..." while it is narrow
const sideArrow = () => document.querySelector('button[data-a-target="side-nav-arrow"], #side-nav button[aria-label*="ollapse" i], #side-nav button[aria-label*="xpand" i], nav button[aria-label*="Collapse Side" i], nav button[aria-label*="Expand Side" i]');
function collapseTry() {
  if (S.sidebar !== 'collapse' || sb.done) return;
  const b = sideArrow();
  if (b) {
    const open = /collapse/i.test(b.getAttribute('aria-label') || b.textContent || '') || b.getAttribute('aria-expanded') === 'true';
    if (open && sb.tries < 3) { sb.tries++; b.click(); setTimeout(collapseTry, 700); return; } // check it worked, at most 3 presses
    sb.done = true; // collapsed (by us, remembered by Twitch, or already)
  } else if (now() - sb.start < 20000) setTimeout(collapseTry, 500); // the arrow is drawn a moment after the page
}
function collapseSoon() { if (S.sidebar === 'collapse' && !sb.q) { sb.q = true; setTimeout(() => { sb.q = false; collapseTry(); }, 100); } }

// ---- "mature audiences" warning: press "Start Watching" ourselves (Twitch asks per stream when you aren't logged in) ----
const mt = { q: false, seen: new WeakMap() };
// Twitch's wording is "Start Watching"; the button is matched by that text, or by the attribute Twitch gives it, and only
// inside the warning overlay (an element whose attribute or text mentions the mature warning), never anywhere else on the page.
const GATE = '[data-a-target*="content-classification-gate" i], [data-a-target*="mature" i], [class*="content-classification-gate" i]';
function matureButton() {
  for (const b of document.querySelectorAll('button[data-a-target*="start-watching" i], button[data-a-target*="content-classification-gate" i]')) return b;
  for (const g of document.querySelectorAll(GATE)) for (const b of g.querySelectorAll('button')) if (/^\s*start watching\s*$/i.test(b.textContent || '')) return b;
  for (const b of document.querySelectorAll('[data-a-target="player-overlay-mature-accept"], button[data-a-target*="mature-accept" i]')) return b;
  return null;
}
function matureTry() {
  if (!S.autoMature) return;
  const b = matureButton();
  if (!b) return;
  const n = mt.seen.get(b) || 0;
  if (n >= 3) return; // never loops on a button that stays
  mt.seen.set(b, n + 1);
  b.click();
  setTimeout(matureTry, 1000); // still there after a second: try again (at most 3 times per prompt)
}
function matureSoon() { if (S.autoMature && !mt.q) { mt.q = true; setTimeout(() => { mt.q = false; matureTry(); }, 150); } }

// ---- "Recent Recaps": the row has a heading with those words (no stable hook), so find it and hide its whole section ----
const rc = { q: false };
function recapSweep() {
  if (!S.hide.recaps) return;
  for (const h of document.querySelectorAll('h2, h3')) {
    if ((h.textContent || '').trim().toLowerCase() !== 'recent recaps') continue;
    let sec = h.parentElement; // climb to the first box that also holds the carousel
    for (let i = 0; i < 6 && sec && !sec.querySelector('.preview-card-carousel, [data-test-selector*="carousel" i]'); i++) sec = sec.parentElement;
    if (sec && sec !== document.body && sec.querySelector('.preview-card-carousel, [data-test-selector*="carousel" i]') && !sec.hasAttribute('tl-gone')) { sec.setAttribute('tl-gone', 'recaps'); }
  }
}
function recapSoon() { if (S.hide.recaps && !rc.q) { rc.q = true; setTimeout(() => { rc.q = false; recapSweep(); }, 400); } }

// ---- "Hide Labeled Content" (user menu > Labeled Content): Twitch hides labeled streams until you turn that switch off. ----
// Twitch keeps the choice on its side (nothing in cookies or page storage changes), so this does what you would do by hand:
// opens the user menu, opens Labeled Content, turns the switch off if it is on, closes the menu, and reloads the page ONCE
// (Twitch only applies it after a reload). Checked on the first Twitch page of the day and when the switch is turned on;
// the menu is hidden (html[tl-probe]) while this runs. Never reloads twice in a row.
let labBusy = false;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 4000) { const t = now(); for (;;) { const v = fn(); if (v) return v; if (now() - t > ms) return null; await sleep(120); } }
const byText = (sel, re, root = document) => [...root.querySelectorAll(sel)].find((e) => re.test((e.textContent || '').trim()) && (e.textContent || '').length < 60);
let labLog = [];
const step = (t) => labLog.push(t);
async function labeledCheck(force, manual) {
  if (labBusy) return manual ? 'A check is already running, try again in a few seconds' : undefined;
  if (window !== window.top) return;
  if (!manual && !S.showLabeled) return;
  labLog = [];
  let rec = null;
  try { rec = (await chrome.storage.local.get('tlLabeled')).tlLabeled; } catch {}
  let seen = false; try { seen = localStorage.getItem('tl-labeled-seen') === '1'; } catch {} // Twitch's own site data wiped (browser clears it on close) = this marker gone too: check again at once
  if (!manual && !force && seen && rec && now() - rec.at < 864e5) return; // otherwise once a day
  labBusy = true;
  let menuBtn = null, flipped = false, miss = true;
  try {
    await waitFor(() => document.readyState !== 'loading', 15000);
    await sleep(1200); // let Twitch draw its header
    menuBtn = await waitFor(() => document.querySelector('button[data-a-target="user-menu-toggle"]'), 10000);
    if (!menuBtn) { step('user menu button not found'); return; }
    step('menu button found');
    root.setAttribute('tl-probe', ''); // hides the pop-up while we use it
    if (menuBtn.getAttribute('aria-expanded') !== 'true') menuBtn.click();
    const item = await waitFor(() => byText('button, [role="menuitem"], a', /^labeled content$/i), 4000);
    if (!item) { step('no "Labeled Content" entry in the menu (menu text: ' + ((document.querySelector('[data-popper-placement]') || {}).textContent || 'none').slice(0, 120) + ')'); return; } // no such entry (for example a logged-in menu): nothing to do
    step('entry found'); item.click();
    // the switch must belong to the Labeled Content row: never the dark-mode toggle that sits in the main menu
    const rowText = (i) => { let e = i.parentElement; for (let n = 0; e && n < 5; n++, e = e.parentElement) { const t = (e.textContent || '').trim(); if (t && t.length < 160) return t; } return ''; };
    const labSw = () => [...document.querySelectorAll('input[role="switch"]')].find((i) => !i.closest('[data-a-target="dark-mode-toggle"], [data-test-selector*="dark-mode" i]') && /labeled/i.test(rowText(i)));
    const sw = await waitFor(labSw, 4000);
    if (!sw) { step('Labeled Content switch not found; switches seen: ' + [...document.querySelectorAll('input[role="switch"]')].map((i) => (i.closest('[data-a-target]') || i).getAttribute('data-a-target') + '/' + rowText(i).slice(0, 40)).join(' | ')); return; }
    miss = false;
    step('switch found, ' + (sw.hasAttribute('aria-checked') ? 'aria-checked=' + sw.getAttribute('aria-checked') : 'checked=' + sw.checked) + '; html: ' + (sw.closest('label') || sw.parentElement || sw).outerHTML.slice(0, 400) + ' | row: ' + rowText(sw).slice(0, 80));
    const isOn = () => (sw.hasAttribute('aria-checked') ? sw.getAttribute('aria-checked') === 'true' : sw.checked); // Twitch keeps aria-checked in step with the switch
    if (isOn()) {
      // press what a person presses (the visible switch / its label), not just the hidden input, then give Twitch time to save
      const hit = sw.closest('label') || sw.parentElement || sw;
      hit.click(); await sleep(400);
      if (isOn()) { sw.click(); await sleep(400); } // the label did nothing: try the input itself
      await sleep(1800); // Twitch saves the choice in the background; closing the menu or reloading too soon can drop it
      flipped = !isOn(); // only counts if it really switched
      step(flipped ? 'clicked, switch now reads off' : 'clicked, but the switch still reads on');
    } else step('switch already off');
  } catch (e) { step('error: ' + (e && e.message)); } finally {
    try { if (menuBtn && menuBtn.getAttribute('aria-expanded') === 'true') menuBtn.click(); } catch {}
    setTimeout(() => root.removeAttribute('tl-probe'), 400);
    try { localStorage.setItem('tl-labeled-seen', '1'); } catch {} // also after a miss: without it the menu was opened again on every page
    try { await chrome.storage.local.set({ tlLabeled: { at: miss ? now() - 864e5 + 36e5 : flipped ? now() - 864e5 + 6e4 : now() } }); } catch {} // a miss is tried again in an hour
    labBusy = false;
  }
  if (flipped) {
    let last = 0; try { last = Number(localStorage.getItem('tl-labeled-reload')) || 0; } catch {}
    if (!manual && now() - last < 6e5) return labLog.join(' > '); // already reloaded for this in the last 10 minutes
    try { localStorage.setItem('tl-labeled-reload', String(now())); } catch {}
    const n = document.createElement('div'); n.id = 'tl-note';
    n.textContent = 'Leveler: showing labeled content, reloading once';
    n.style.cssText = 'position:fixed;z-index:2147483647;left:50%;top:16px;transform:translateX(-50%);padding:8px 14px;border-radius:6px;background:#18181b;color:#efeff1;font:13px sans-serif;border:1px solid #9147ff';
    document.documentElement.append(n);
    setTimeout(() => location.reload(), manual ? 2500 : 600);
  }
  return labLog.join(' > ');
}
try { chrome.runtime.onMessage.addListener((m, _s, reply) => { if (m && m.tlLabeledNow && window === window.top) { labeledCheck(true, true).then((r) => reply(r || labLog.join(' > ') || 'nothing ran'), () => reply('error')); return true; } }); } catch {}

// ---- Language filter on browse / category pages ("Language" button -> list of check boxes). Twitch keeps the choice in the page's site data (wiped when the browser clears it on exit) ----
// so it is picked once (a marker in the same site data records which language was picked, so a wipe brings it back), and never overrides a change you make by hand afterwards. Several languages can be ticked at once; one dropped from the setting is unticked.
const lg = { busy: false, q: false, path: '', tries: 0, log: [] };
const lgStep = (t) => lg.log.push(t);
const lgPage = () => /^\/directory(\/?$|\/(category|game|all)(\/|$))/.test(location.pathname); // /directory itself, category pages and /directory/all
const lgButton = () => [...document.querySelectorAll('button.tw-select-button, button[aria-haspopup="true"]')].find((b) => /^language\s*\(?\d*\)?$/i.test(((b.querySelector('[data-a-target="tw-core-button-label-text"]') || b).textContent || '').trim())); // the label may grow ("Language (2)") once something is picked
const lgLabel = (i) => (i.id && document.querySelector('label[for="' + CSS.escape(i.id) + '"]')) || null;
const lgBox = (name) => { for (const i of document.querySelectorAll('input.tw-checkbox__input[type="checkbox"], input[data-a-target="tw-checkbox"]')) { const l = lgLabel(i); if (l && (l.textContent || '').trim().toLowerCase() === name.toLowerCase()) return i; } return null; };
const lgKey = (a) => JSON.stringify([...a].sort());
const lgMark = () => { try { return localStorage.getItem('tl-lang') || ''; } catch { return ''; } }; // what was picked, kept in the same site data as Twitch's own choice
async function lgSet(box, want, name) { // make one box ticked / unticked the way a person would (label first, then the box itself)
  if (box.checked === want) { lgStep(name + (want ? ' already ticked' : ' already unticked')); return true; }
  (lgLabel(box) || box).click(); await sleep(350);
  if (box.checked !== want) { box.click(); await sleep(350); }
  lgStep(name + (box.checked === want ? (want ? ' ticked' : ' unticked') : ' did not change'));
  return box.checked === want;
}
// Twitch may close or redraw the list after a tick: reopen it when a box is not there, then wait for it
async function lgOpen(btn, name) {
  let b = lgBox(name); if (b) return b;
  const cur = lgButton() || btn;
  if (cur && cur.getAttribute('aria-expanded') !== 'true') cur.click();
  return await waitFor(() => lgBox(name), 3000);
}
// languages this extension ticked earlier (the marker lives in Twitch's site data, wiped together with Twitch's own choice); an emptied list means "off" and still unticks them
const lgPrev = () => { try { return JSON.parse(lgMark() || '[]'); } catch { return []; } };
async function langRun(manual) {
  if (window !== window.top || lg.busy || so.busy || (!S.languages.length && !lgPrev().length)) return lg.busy || so.busy ? 'already running' : 'no language chosen in the popup';
  lg.busy = true; lg.log = []; let btn = null, done = false; const want = [...S.languages]; // as chosen now: the setting can change while this runs
  try {
    btn = await waitFor(lgButton, manual ? 4000 : 1500);
    if (!btn) { lgStep('"Language" button not found; buttons seen: ' + [...document.querySelectorAll('button.tw-select-button, button[aria-haspopup="true"]')].slice(0, 8).map((x) => (x.textContent || '').trim().slice(0, 30)).join(' | ')); return lg.log.join(' > '); }
    lgStep('language button found');
    root.setAttribute('tl-probe', '');
    if (btn.getAttribute('aria-expanded') !== 'true') btn.click();
    const probe = want[0] || lgPrev()[0];
    const first = await waitFor(() => lgBox(probe), 4000);
    if (!first) { lgStep('no "' + probe + '" box; boxes seen: ' + [...document.querySelectorAll('input.tw-checkbox__input')].slice(0, 6).map((i) => (lgLabel(i) || {}).textContent).join(', ')); return lg.log.join(' > '); }
    const prev = lgPrev();
    done = true;
    for (const n of prev) if (!want.includes(n)) { const b = await lgOpen(btn, n); if (b && b.checked) await lgSet(b, false, n); } // languages dropped from the setting are unticked
    for (const n of want) { const b = await lgOpen(btn, n); if (!b) { lgStep('no "' + n + '" box'); done = false; continue; } if (!(await lgSet(b, true, n))) done = false; }
    await sleep(300);
  } catch (e) { lgStep('error: ' + (e && e.message)); done = false; } finally {
    try { btn = lgButton() || btn; if (btn && btn.getAttribute('aria-expanded') === 'true') { btn.click(); await sleep(250); if (btn.getAttribute('aria-expanded') === 'true') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true })); } } catch {}
    setTimeout(() => root.removeAttribute('tl-probe'), 400);
    if (done) { try { localStorage.setItem('tl-lang', lgKey(want)); } catch {} }
    lg.busy = false; lg.ok = done;
    if (!manual && (S.languages.length || lgPrev().length) && lgMark() !== lgKey(S.languages)) setTimeout(() => langSoon(true), 500); // the choice changed while this ran: go again
  }
  return lg.log.join(' > ');
}
function langSoon(force) {
  if (!ready || !lgPage() || lg.q || (!S.languages.length && !lgPrev().length)) return; // off, and nothing of ours to untick
  if (lgMark() === lgKey(S.languages)) return; // already picked (the marker is wiped together with Twitch's own choice)
  if (lg.path !== location.pathname) { lg.path = location.pathname; lg.tries = 0; }
  if (lg.tries >= 3) return;
  lg.q = true;
  setTimeout(async () => { lg.q = false; if (lg.busy || so.busy) { setTimeout(() => langSoon(true), 800); return; } if (lgMark() === lgKey(S.languages) || !lgButton()) return; lg.tries++; await langRun(false); if (lg.ok) lg.tries = 0; /* only failed attempts count toward the limit of 3 */ }, force ? 300 : 800);
}
try { chrome.runtime.onMessage.addListener((m, _s, reply) => { if (m && m.tlLangNow && window === window.top) { langRun(true).then((r) => reply(r || lg.log.join(' > ') || 'nothing ran'), () => reply('error')); return true; } }); } catch {}
// ---- "Sort by" on browse / category pages (button#browse-sort-drop-down -> list of four sorts) ----
// Looked at on every new page; if the button already shows the wanted sort nothing is opened. A change made by hand afterwards is not overridden.
const so = { busy: false, q: false, path: '', key: null, tries: 0, log: [], done: '', ok: false, t0: 0 };
const soStep = (t) => so.log.push(t + ' (' + (now() - (so.t0 || now())) + ' ms)');
const soButton = () => document.getElementById('browse-sort-drop-down');
const soLabel = (b) => (((b && b.firstElementChild) || b || {}).textContent || '').trim();
const soOpen = (b) => !!b && b.getAttribute('aria-expanded') === 'true';
const soOption = (name) => {
  const box = document.getElementById('browse-sort-drop-down-list') || document.querySelector('[role="listbox"]'); if (!box) return null;
  const hits = [...box.querySelectorAll('*')].filter((e) => (e.textContent || '').trim() === name);
  return hits.find((e) => e.matches('[role="option"], button, a, li')) || hits[hits.length - 1] || null; // the innermost element with that text bubbles up to the real item
};
async function sortRun(manual) {
  if (window !== window.top || so.busy || lg.busy || !S.sort) return so.busy || lg.busy ? 'already running' : 'no sort chosen in the popup';
  so.busy = true; so.log = []; so.t0 = now(); let btn = null, done = false; const want = S.sort;
  try {
    btn = await waitFor(soButton, manual ? 4000 : 1500);
    if (!btn) { soStep('sort button not found'); return so.log.join(' > '); }
    soStep('sort button found (showing "' + soLabel(btn) + '")');
    if (soLabel(btn) === want) { soStep('already "' + want + '"'); done = true; return so.log.join(' > '); }
    root.setAttribute('tl-probe', '');
    let opt = null;
    for (let k = 0; k < 4 && !opt; k++) {
      const cur = soButton() || btn;
      if (cur && !soOpen(cur)) cur.click();
      opt = await waitFor(() => soOption(want), 1800);
      if (!opt) soStep('list not there yet' + (k < 3 ? ', trying again' : ''));
    }
    if (!opt) { const lb = document.getElementById('browse-sort-drop-down-list') || document.querySelector('[role="listbox"]'); soStep('no "' + want + '" entry; list text: ' + (lb ? (lb.textContent || '').slice(0, 100) : 'no list')); return so.log.join(' > '); }
    opt.click();
    done = !!(await waitFor(() => soLabel(soButton()) === want, 2500));
    soStep(done ? 'selected "' + want + '"' : 'clicked, but the button still shows "' + soLabel(soButton()) + '"');
  } catch (e) { soStep('error: ' + (e && e.message)); done = false; } finally {
    try { btn = soButton() || btn; if (soOpen(btn)) { btn.click(); await sleep(250); if (soOpen(btn)) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true })); } } catch {}
    setTimeout(() => root.removeAttribute('tl-probe'), 400);
    if (done && want === S.sort) so.done = location.pathname;
    so.busy = false; so.ok = done;
    if (want !== S.sort) setTimeout(() => sortSoon(true), 500); // the choice changed while this ran: go again
  }
  return so.log.join(' > ');
}
function sortSoon(force) {
  if (!ready || !S.sort || !lgPage() || so.q) return;
  if (so.key !== S.sort) { so.key = S.sort; so.done = ''; so.tries = 0; } // a changed choice applies to the page that is open
  if (so.path !== location.pathname) { so.path = location.pathname; so.tries = 0; so.done = ''; }
  if (so.done === location.pathname || so.tries >= 3) return;
  so.q = true;
  setTimeout(async () => {
    so.q = false; if (so.busy || lg.busy) { setTimeout(() => sortSoon(true), 800); return; } // one list at a time: the language list may be in use
    const b = soButton(); if (!b || so.done === location.pathname) return;
    if (soLabel(b) === S.sort) { so.done = location.pathname; return; }
    so.tries++; await sortRun(false); if (so.ok) so.tries = 0;
  }, force ? 300 : 800);
}
try { chrome.runtime.onMessage.addListener((m, _s, reply) => { if (m && m.tlSortNow && window === window.top) { sortRun(true).then((r) => reply(r || so.log.join(' > ') || 'nothing ran'), () => reply('error')); return true; } }); } catch {}

// ---- Storage check (read-only, for the popup's Storage check button): lists what this site keeps in its site data about volume / mute, and every key name ----
let storeDbs = '(not read yet: run again)';
function storeReport() {
  const out = [location.hostname + location.pathname];
  for (const [label, st] of [['localStorage', 'localStorage'], ['sessionStorage', 'sessionStorage']]) {
    try {
      const s = window[st], keys = []; for (let i = 0; i < s.length; i++) keys.push(s.key(i));
      const hit = keys.filter((k) => /vol|mute|sound|audio|ivs|player|prefer/i.test(k));
      out.push(label + ': ' + keys.length + ' keys');
      for (const k of hit) out.push('  ' + k + ' = ' + (/token|auth|secret|session|passw|login|jwt|email|user/i.test(k) ? '(hidden: the name suggests a login detail)' : String(s.getItem(k)).slice(0, 600)));
      if (!hit.length) out.push('  (no key with volume / mute / sound / audio / ivs / player in its name)');
      out.push('  all key names: ' + keys.map((k) => k.slice(0, 60)).join(', ').slice(0, 1500));
    } catch (e) { out.push(label + ': not readable (' + e.name + ')'); }
  }
  try { out.push('cookie names (values are never shown: they can hold a login): ' + (document.cookie.split('; ').filter(Boolean).map((c) => c.split('=')[0].slice(0, 60)).join(', ') || 'none').slice(0, 1200)); } catch { out.push('cookies: not readable'); }
  try { indexedDB.databases().then((a) => { storeDbs = a.map((x) => x.name).join(', ') || 'none'; }, () => {}); out.push('IndexedDB databases (as of the previous run): ' + storeDbs); } catch {}
  const v = document.querySelector('video');
  out.push(v ? 'video element: volume ' + v.volume.toFixed(2) + ', muted ' + v.muted : 'no video element on this page right now');
  return out.join('\n');
}
try { chrome.runtime.onMessage.addListener((m, _s, reply) => { if (m && m.tlStoreNow && window === window.top) { reply(storeReport()); } }); } catch {}
// ---- Volume check (read-only, for the popup's Volume check button): the setting, what Twitch has saved, and what the player shows ----
function volumeReport() {
  const out = ['setting "Start streams at 100% volume" is ' + (S.fullVolume ? 'on' : 'off')];
  try {
    const g = (k) => { const x = localStorage.getItem(k); return x === null ? 'not saved' : x; };
    out.push('saved volume (what Twitch starts at): ' + g(VOLKEY), 'video-muted saved: ' + g('video-muted'), 'volume kept to put back when switched off: ' + (localStorage.getItem(VOLPREV) === null ? 'none' : localStorage.getItem(VOLPREV) === '' ? 'nothing was saved before' : localStorage.getItem(VOLPREV)));
  } catch { out.push('site data not readable'); }
  const v = playerVideo();
  out.push(v ? 'video volume ' + v.volume.toFixed(2) + ', muted ' + v.muted + ', ' + (v.paused ? 'paused' : 'playing') : 'no video element on this page right now');
  const sl = document.querySelector('input[data-a-target="player-volume-slider"], input[type="range"][aria-label*="olume" i]');
  out.push(sl ? 'player slider reads ' + sl.value + ' (range ' + (sl.min || '0') + ' to ' + (sl.max || '1') + ')' : 'volume slider not found (Twitch draws it when you move the mouse over the player)');
  out.push('page has had a click or key press: ' + ((navigator.userActivation && navigator.userActivation.hasBeenActive) ? 'yes' : 'no'));
  out.push('address ' + location.pathname);
  return out.join(' > ');
}
try { chrome.runtime.onMessage.addListener((m, _s, reply) => { if (m && m.tlVolNow && window === window.top) reply(volumeReport()); }); } catch {}
// ---- things that need the page to exist: only watched while a switch that needs them is on ----
const needsWatch = () => S.autoTheatre || S.autoUnmute || S.hide.header;
const needsTips = () => S.hide.tips || S.hide.leaderboard;
let timer = null, sweepQ = false, watchQ = false, lbQ = false;
function schedule() { // poll only while there is still work; the observer wakes things up on page changes
  if (needsWatch() && !timer) timer = setInterval(watch, 1000);
  else if (!needsWatch() && timer) { clearInterval(timer); timer = null; if (!S.hide.header) root.removeAttribute('tl-watch'); }
  if (needsWatch()) watch();
  if (needsTips()) sweep();
}
new MutationObserver(() => {
  if (S.autoMature) matureSoon();
  langSoon(); sortSoon();
  if (S.sidebar === 'collapse' && !sb.done) collapseSoon();
  if (S.hide.recaps) recapSoon();
  if (needsWatch() && !watchQ) { watchQ = true; setTimeout(() => { watchQ = false; if (st.path !== location.pathname && !timer) timer = setInterval(watch, 1000); watch(); }, 500); }
  if (S.hide.leaderboard && !lbQ) { lbQ = true; requestAnimationFrame(() => { lbQ = false; lbSweep(true); }); } // the box is cheap to spot by its shape: hide it on the very next frame, not after the 1 s sweep
  if (needsTips() && !sweepQ) { sweepQ = true; setTimeout(() => { sweepQ = false; sweep(); }, 1000); }
}).observe(root, { childList: true, subtree: true });

// "Tip pop-ups": small balloons in chat have no stable hook, so match their wording and hide the balloon.
const TIPS = [/can be disabled in\s*settings/i];
// chat top leaderboard (bits / gifted subs): found by its wording ("Cheer to take #3!", "Gift to take #2") and the box around it is marked
const LB = /\b(cheer|gift|sub|give)\w*\s+(\d+\s+\w+\s+)?to\s+(take|reach|become)\s+#\d/i;
function lbFind(shapeOnly) {
  const out = [], room = document.querySelector('section[data-test-selector="chat-room-component-layout"], .chat-room'); if (!room) return out;
  const stop = '[data-a-target="chat-input"], textarea, [data-test-selector="chat-scrollable-area__message-container"], .chat-scrollable-area__message-container, .chat-line__message';
  // the whole box: from a starting element go up as long as the box still holds no chat messages and no chat input (it ends just below where the leaderboard meets the chat),
  // which takes in the arrows either side of it and the padding around it, not only the inner animated part
  const up = (el) => { let box = el; while (box.parentElement && box.parentElement !== room && !box.parentElement.querySelector(stop)) box = box.parentElement; return box !== room && !box.querySelector(stop) ? box : null; };
  const seen = new Set(), add = (box, text) => { if (box && !seen.has(box)) { seen.add(box); out.push({ el: box, text }); } };
  const w = document.createTreeWalker(room, NodeFilter.SHOW_TEXT); // 1) by its wording (skipped on the fast path: it reads all of chat's text)
  if (!shapeOnly) for (let n = w.nextNode(); n; n = w.nextNode()) if (LB.test(n.nodeValue || '') && n.parentElement) add(up(n.parentElement), (n.nodeValue || '').trim());
  // 2) by its shape: the board is empty between its rotating slides (no wording then), but it always has Twitch's transition group and its two arrow buttons
  for (const g of room.querySelectorAll('.tw-transition-group')) { const box = up(g); if (box && box.querySelectorAll('button').length >= 2) add(box, '(no text at the moment; found by its shape: transition group + arrows)'); }
  return out;
}
function lbSweep(shapeOnly) {
  if (!S.hide.leaderboard) return;
  for (const { el } of lbFind(shapeOnly)) if (!el.hasAttribute('tl-gone')) el.setAttribute('tl-gone', 'leaderboard');
}
function lbCheck() {
  const log = [], hits = lbFind(), css = document.querySelectorAll('.chat-room [class*="leaderboard" i], .chat-room [data-test-selector*="leaderboard" i]').length;
  log.push('switch is ' + (S.hide.leaderboard ? 'on' : 'off'));
  log.push('elements with "leaderboard" in a class / test id inside chat: ' + css);
  log.push('boxes found by the wording "... to take #N": ' + hits.length);
  for (const h of hits.slice(0, 3)) log.push('"' + h.text.slice(0, 40) + '" in <' + h.el.tagName.toLowerCase() + ' class="' + (h.el.className || '').toString().slice(0, 70) + '"> ' + Math.round(h.el.getBoundingClientRect().width) + 'x' + Math.round(h.el.getBoundingClientRect().height) + (h.el.hasAttribute('tl-gone') ? ' (hidden)' : ' (showing)'));
  if (!hits.length) { const room = document.querySelector('section[data-test-selector="chat-room-component-layout"], .chat-room'); log.push(room ? 'nothing with that wording; the first 400 characters of chat text: ' + (room.innerText || '').replace(/\s+/g, ' ').slice(0, 400) : 'chat not found: open a stream with chat first'); }
  return log.join(' > ');
}
try { chrome.runtime.onMessage.addListener((m, _s, reply) => { if (m && m.tlTopNow && window === window.top) reply(lbCheck()); }); } catch {}
function sweep() {
  lbSweep();
  if (!S.hide.tips) return;
  for (const b of document.querySelectorAll('[class*="callout"], [class*="balloon"], [class*="tooltip"], [role="dialog"]')) {
    if (b.hasAttribute('tl-gone') || b.querySelector('textarea, input[type=text], [data-a-target="chat-input"]')) continue;
    const txt = b.textContent || '';
    if (txt.length < 200 && TIPS.some((r) => r.test(txt)) && b.querySelector('button')) b.setAttribute('tl-gone', 'tips');
  }
}

// Video pages: mark <html tl-watch> (used by the header switch); optionally enter theatre mode and unmute.
// On the first stream after a browser start the player isn't ready when its buttons appear, so a click then is lost;
// each action waits for the video to load and retries (at most 25 s per channel).
// Browsers may refuse to unmute a video before the page has had a click or key press, and pause it instead (Twitch logs
// "Unmuting failed and the element was paused"). Auto unmute tries once straight away and backs off if that happens.
let activeAt = navigator.userActivation?.hasBeenActive ? now() : 0;
// You press the mute button, move the volume or press "m" yourself: from then on the sound of this stream is yours, auto unmute leaves it alone.
// (Registered before the listener below: a first click on the page that is on the mute button must not be answered with a press of our own.)
const VOLUME_CONTROL = 'button[data-a-target="player-mute-unmute-button"], [data-a-target="player-volume-slider"]';
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, (e) => {
  if (!e.isTrusted) return;
  const el = e.composedPath()[0], at = (q) => !!(el && el.closest && el.closest(q));
  const key = ev === 'keydown' ? e.key : '';
  const mine = key ? (!e.ctrlKey && !e.altKey && !e.metaKey && ((/^m$/i.test(key) && !at('input:not([type="range"]), textarea, select') && !(el && el.isContentEditable)) || (/^(Enter| |Arrow\w+|Home|End|PageUp|PageDown)$/.test(key) && at(VOLUME_CONTROL)))) : at(VOLUME_CONTROL);
  if (mine) { newPage(); st.unmuteDone = true; }
}, true);
for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, (e) => { if (e.isTrusted && !activeAt) { activeAt = now(); watch(); } }, true);
const st = { path: '', start: 0, theatreDone: false, unmuteDone: false, tLast: 0, uLast: 0, tClicks: 0, tLabel: '' };
function newPage() { if (st.path !== location.pathname) Object.assign(st, { path: location.pathname, start: now(), theatreDone: false, unmuteDone: false, clicked: false, needClick: false, tClicks: 0, tLabel: '' }); }
// the player's own video first (a preview video may come earlier on the page)
const playerVideo = () => document.querySelector('[data-a-target="video-player"] video, [data-test-selector="video-player"] video, .video-player video') || document.querySelector('video');
function theatreButton() { return document.querySelector('button[data-a-target*="theat" i], button[aria-label*="theat" i]'); }
const busy = () => now() - st.start <= 25000 || (S.autoUnmute && activeAt && now() - activeAt < 25000);
function watch() {
  newPage();
  // Nothing left to do on this channel (and no header switch needing page tracking): stop polling until the page changes.
  if (!S.hide.header && !busy()) { if (timer) { clearInterval(timer); timer = null; } return; }
  const b = theatreButton();
  const player = document.querySelector('[data-a-target="video-player"], [data-test-selector="video-player"], [data-a-player-type], .video-player, main video');
  if (b || player) root.setAttribute('tl-watch', ''); else root.removeAttribute('tl-watch');
  const v = playerVideo();
  if (!v || v.readyState < 1) return;
  if (S.autoTheatre && b && !st.theatreDone) {
    const label = b.getAttribute('aria-label') || '';
    // Already in it; or our click changed the button's text, which works in every language Twitch is shown in. A text that is neither is pressed 3 times at most.
    if (/^exit/i.test(label) || (st.tClicks && label !== st.tLabel)) st.theatreDone = true;
    else if (now() - st.tLast > 1500 && (st.tClicks < 3 || /^theat/i.test(label))) { st.tLast = now(); st.tClicks++; st.tLabel = label; b.click(); }
  }
  if (S.autoUnmute && !st.unmuteDone && (!st.needClick || activeAt) && now() - Math.max(st.start, activeAt) < 25000) {
    const m = document.querySelector('button[data-a-target="player-mute-unmute-button"]');
    if (m && v.muted && /^unmute/i.test(m.getAttribute('aria-label') || '')) {
      if (now() - st.uLast > 1500) {
        st.uLast = now(); st.clicked = true; m.click();
        // Before any click on the page the browser may refuse the unmute and PAUSE the stream instead. If that happens,
        // put the mute back and resume (muted playback is always allowed), then wait for the first real click to retry.
        if (!activeAt) setTimeout(() => {
          if (!v.paused) return;
          st.needClick = true; st.clicked = false;
          const m2 = document.querySelector('button[data-a-target="player-mute-unmute-button"]');
          if (m2 && /^mute/i.test(m2.getAttribute('aria-label') || '')) m2.click();
          v.muted = true; v.play().catch(() => {});
        }, 700);
      }
    } else if (m && !v.muted && st.clicked) st.unmuteDone = true; // our click worked; don't fight a mute you press later
  }
}
