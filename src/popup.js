import { ACCENTS, SORTS, LANGS, DEFAULTS, HIDE, KEY, QUALITIES, SIDEBAR, sanitize } from './settings.js';
const $ = (id) => document.getElementById(id);
let s = sanitize(null);
const save = (patch) => { s = sanitize({ ...s, ...patch }); chrome.storage.local.set({ [KEY]: s }); render(); };
const dbLabel = (d) => d === 0 ? '0 dB (100%)' : `${d > 0 ? '+' : ''}${d} dB (${Math.round(Math.pow(10, d / 20) * 100)}%)`;
for (const [v, [n]] of Object.entries(ACCENTS)) { const o = document.createElement('option'); o.value = v; o.textContent = n; $('accent').append(o); }
$('accent').addEventListener('change', (e) => save({ accent: e.target.value }));
for (const [v, n] of Object.entries(QUALITIES)) { const o = document.createElement('option'); o.value = v; o.textContent = n; $('quality').append(o); }
for (const [v, n] of Object.entries(SIDEBAR)) { const o = document.createElement('option'); o.value = v; o.textContent = n; $('sidebar').append(o); }
for (const [k, n] of Object.entries(HIDE)) {
  const l = document.createElement('label'); l.className = 'hrow'; const i = document.createElement('input'); i.type = 'checkbox'; i.dataset.k = k;
  i.addEventListener('change', () => save({ hide: { ...s.hide, [k]: i.checked } }));
  const sp = document.createElement('span'); sp.textContent = n; l.append(sp, i); $('hide').append(l);
}
for (const [v, n] of Object.entries(SORTS)) { const o = document.createElement('option'); o.value = v; o.textContent = n; $('sort').append(o); }
$('sort').addEventListener('change', (e) => save({ sort: e.target.value }));
for (const n of LANGS) {
  const l = document.createElement('label'); const i = document.createElement('input'); i.type = 'checkbox'; i.value = n;
  i.addEventListener('change', () => save({ languages: [...$('languages').querySelectorAll('input:checked')].map((x) => x.value) }));
  l.append(i, document.createTextNode(n)); $('languages').append(l);
}
$('sidebar').addEventListener('change', (e) => save({ sidebar: e.target.value }));
$('showLabeled').addEventListener('change', (e) => save({ showLabeled: e.target.checked }));
// "Run" buttons: ask the open Twitch tab to run a check and show its step-by-step result (with a copy button)
function checker(pre, msg, summarize, wait) {
  const sum = $(pre + 'Sum'), box = $(pre + 'Box'), out = $(pre + 'Res'), go = $(pre + 'Now'), cp = $(pre + 'Copy');
  go.addEventListener('click', async () => {
    sum.textContent = 'Running (' + wait + ')...'; box.hidden = true; go.disabled = true;
    let r = '';
    try {
      const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
      r = (await chrome.tabs.sendMessage(t.id, { [msg]: true })) || '';
    } catch { sum.textContent = 'Open the right twitch.tv page in this tab first (reload it if it was open before installing).'; go.disabled = false; return; }
    go.disabled = false; sum.textContent = summarize(r); out.textContent = r.split(' > ').join('\n'); box.hidden = !r;
  });
  cp.addEventListener('click', async () => { try { await navigator.clipboard.writeText(out.textContent); cp.textContent = 'Copied'; } catch { const g = document.createRange(); g.selectNodeContents(out); getSelection().removeAllRanges(); getSelection().addRange(g); cp.textContent = 'Selected: press Ctrl+C'; } setTimeout(() => { cp.textContent = 'Copy details'; }, 1800); });
}
const bad = /not found|no "|error|still reads|still unticked|unticked'|already running|no language/;
checker('tp', 'tlTopNow', (r) => /boxes found by the wording "... to take #N": 0/.test(r) ? 'Nothing found: Copy details and send them.' : /\(hidden\)/.test(r) ? 'Found and hidden.' : 'Found: see the details.', 'a moment');
checker('lab', 'tlLabeledNow', (r) => /switch now reads off/.test(r) ? 'Turned off. The page reloads once.' : /already off/.test(r) ? 'Already off, nothing to change.' : bad.test(r) ? 'Did not work: see the details.' : 'Done: see the details.', 'about 10 seconds');
checker('vo', 'tlVolNow', (r) => /saved volume[^>]*: 1(?= >|$)/.test(r) ? 'Saved volume is 100%.' : 'Saved volume is not 100%: see the details.', 'a moment');
checker('st', 'tlStoreNow', (r) => /= /.test(r) ? 'Found volume entries: Copy details and send them.' : 'No volume entry found: Copy details anyway.', 'a moment');
checker('so', 'tlSortNow', (r) => /selected|already "/.test(r) ? (/already/.test(r) ? 'Already set, nothing to change.' : 'Sort selected.') : 'Did not work: see the details.', 'a few seconds');
checker('lg', 'tlLangNow', (r) => /still reads unticked|not found|no "|error|already running|no language/.test(r) ? 'Did not work: see the details.' : /ticked/.test(r) ? 'Language selected.' : 'Done: see the details.', 'a few seconds');
$('autoMature').addEventListener('change', (e) => save({ autoMature: e.target.checked }));
$('quality').addEventListener('change', (e) => save({ quality: e.target.value }));
$('autoTheatre').addEventListener('change', (e) => save({ autoTheatre: e.target.checked }));
$('autoUnmute').addEventListener('change', (e) => save({ autoUnmute: e.target.checked }));
function showTab(n) {
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.tab === n);
  for (const p of document.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== n;
  try { localStorage.setItem('tab', n); } catch {}
}
for (const b of document.querySelectorAll('#tabs button')) b.addEventListener('click', () => { clearSearch(); showTab(b.dataset.tab); }); // a tab ends the search (what didn't match stayed hidden)
try { const t = localStorage.getItem('tab'); showTab(document.querySelector('#tabs button[data-tab="' + t + '"]') ? t : 'audio'); } catch { showTab('audio'); } // (an old saved tab name that no longer exists opens Audio)
function render() {
  $('accent').value = s.accent;
  if (matchMedia('(prefers-color-scheme: dark)').matches) { const [, fill, text] = ACCENTS[s.accent]; document.documentElement.style.setProperty('--acc', fill); document.documentElement.style.setProperty('--acc-text', text); }
  $('sort').value = s.sort;
  for (const i of $('languages').querySelectorAll('input')) i.checked = s.languages.includes(i.value); $('sidebar').value = s.sidebar; $('autoMature').checked = s.autoMature; $('showLabeled').checked = s.showLabeled;
  $('autoUnmute').checked = s.autoUnmute;
  $('autoTheatre').checked = s.autoTheatre;
  $('quality').value = s.quality;
  for (const i of document.querySelectorAll('#hide input')) i.checked = s.hide[i.dataset.k];
  $('fullVolume').checked = s.fullVolume; $('enabled').checked = s.enabled; $('autoVolume').checked = s.autoVolume; $('boost').value = s.boost;
  // shown as a percentage too: +6 dB is about 200% volume
  // shown as a percentage too: +6 dB is about 200%, -6 dB about 50%
  const pct = Math.round(Math.pow(10, s.boost / 20) * 100);
  $('boostOut').textContent = s.boost === 0 ? '0 dB (100%)' : `${s.boost > 0 ? '+' : ''}${s.boost} dB (${pct}%)`;
  for (const r of document.querySelectorAll('input[name=strength]')) r.checked = r.value === s.strength;
  $('autoMax').value = s.autoMax; $('autoMin').value = s.autoMin;
  $('autoMaxOut').textContent = dbLabel(s.autoMax); $('autoMinOut').textContent = dbLabel(s.autoMin);
  for (const r of document.querySelectorAll('input[type=range]')) r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%');
  $('autoLimits').classList.toggle('off', !s.autoVolume); // the limits only matter with auto volume on
  markChanged();
}
$('fullVolume').addEventListener('change', (e) => save({ fullVolume: e.target.checked }));
$('enabled').addEventListener('change', (e) => save({ enabled: e.target.checked }));
$('autoVolume').addEventListener('change', (e) => save({ autoVolume: e.target.checked }));
$('boost').addEventListener('input', (e) => save({ boost: Number(e.target.value) }));
$('autoMax').addEventListener('input', (e) => save({ autoMax: Number(e.target.value) }));
$('autoMin').addEventListener('input', (e) => save({ autoMin: Number(e.target.value) }));
for (const r of document.querySelectorAll('input[name=strength]')) r.addEventListener('change', () => save({ strength: r.value }));
const say = (m) => { $('msg').hidden = false; $('msg').textContent = m; };
$('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ leveler: 1, settings: s }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); const d = new Date(), z = (n) => String(n).padStart(2, '0'); a.download = `leveler-for-twitch-settings-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}-${z(d.getMinutes())}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000); say('Settings exported.');
});
$('import').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text()); const o = j && j.leveler === 1 ? j.settings : null;
    if (!o || typeof o !== 'object' || (j.app && j.app !== 'twitch')) throw new Error('not a Leveler for Twitch settings file'); // (Leveler for Kick writes app: 'kick')
    s = sanitize(o); await chrome.storage.local.set({ [KEY]: s }); render(); say('Settings imported.');
  } catch (err) { say('Could not import: ' + err.message); }
  e.target.value = '';
});
$('v').textContent = 'v' + chrome.runtime.getManifest().version;
chrome.storage.local.get(KEY).then((d) => { s = sanitize(d[KEY] || DEFAULTS); render(); });

// a purple dot on every setting that differs from the default
function markChanged() {
  const D = DEFAULTS, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const pairs = { fullVolume: s.fullVolume, enabled: s.enabled, autoVolume: s.autoVolume, boost: s.boost, strength: s.strength, autoMature: s.autoMature, showLabeled: s.showLabeled, sidebar: s.sidebar, autoTheatre: s.autoTheatre, autoUnmute: s.autoUnmute, quality: s.quality, sort: s.sort, languages: s.languages, accent: s.accent };
  for (const [k, v] of Object.entries(pairs)) { const el = k === 'strength' ? $('strength') : k === 'languages' ? $('languages') : $(k); const row = el && el.closest('.row'); if (row) row.classList.toggle('chg', !same(v, D[k])); }
  $('autoLimits').classList.toggle('chg', !same([s.autoMax, s.autoMin], [D.autoMax, D.autoMin]));
  for (const i of document.querySelectorAll('#hide input')) i.closest('.hrow').classList.toggle('chg', !!s.hide[i.dataset.k]);
}
// search: while something is typed, every tab's matching settings are shown together
const searchBox = $('q');
function clearSearch() {
  searchBox.value = '';
  for (const e of document.querySelectorAll('.found')) e.classList.remove('found');
}
function runSearch() {
  const q = searchBox.value.trim().toLowerCase();
  if (!q) { clearSearch(); showTab(localStorage.getItem('tab') || 'audio'); return; }
  let any = false;
  for (const p of document.querySelectorAll('[data-panel]')) {
    let n = 0;
    for (const r of p.querySelectorAll('.row, .hrow, .sec, .note.flat')) { const hit = r.matches('.sec, .note.flat') ? false : r.textContent.toLowerCase().includes(q); r.classList.toggle('found', !hit); if (hit) n++; }
    p.hidden = n === 0; if (n) any = true;
  }
  for (const b of document.querySelectorAll('#tabs button')) b.classList.remove('on');
  void any;
}
searchBox.addEventListener('input', runSearch);
