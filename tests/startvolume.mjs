// "Start streams at 100% volume" (Twitch): writes 1 into the saved "volume" at page start, remembers what was there, puts it back when switched off.
import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
const [, , EXT] = process.argv;
let bad = 0; const ok = (n, c, d = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${d}`); if (!c) bad++; };
async function run(label, before, setting, steps) {
  const ctx = await chromium.launchPersistentContext('/tmp/sv' + Date.now() + Math.random(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  await ctx.route(/www\.twitch\.tv\//, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<video id="v"></video>' }));
  const pg = await ctx.newPage(); await pg.goto('chrome://extensions'); await pg.waitForTimeout(400);
  const id = await pg.evaluate(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id);
  await pg.goto(`chrome-extension://${id}/manifest.json`); const set = (s) => pg.evaluate((s) => chrome.storage.local.set({ levelerSettings: s }), s);
  const p = await ctx.newPage(); await p.goto('https://www.twitch.tv/x'); await p.evaluate((b) => { if (b === null) localStorage.removeItem('volume'); else localStorage.setItem('volume', b); localStorage.removeItem('tl-volume-prev'); }, before);
  await set(setting); await p.waitForTimeout(800);
  await steps({ p, set, vol: () => p.evaluate(() => localStorage.getItem('volume')), reload: async () => { await p.reload(); await p.waitForTimeout(800); } , ok: (n, c, d) => ok(label + ': ' + n, c, d) });
  await ctx.close();
}
await run('had 0.5', '0.5', { fullVolume: true }, async ({ vol, set, ok, reload }) => {
  ok('volume is written as 1', (await vol()) === '1', await vol());
  await reload(); ok('still 1 after a reload', (await vol()) === '1', await vol());
  await set({ fullVolume: false }); await new Promise((r) => setTimeout(r, 600));
  ok('switched off: the old 0.5 is back', (await vol()) === '0.5', await vol());
});
await run('nothing saved', null, { fullVolume: true }, async ({ vol, set, ok }) => {
  ok('volume is written as 1', (await vol()) === '1', await vol());
  await set({ fullVolume: false }); await new Promise((r) => setTimeout(r, 600));
  ok('switched off: the entry is removed again (site default)', (await vol()) === null, await vol());
});
await run('you picked 0.3 yourself after', '0.5', { fullVolume: true }, async ({ p, vol, set, ok }) => {
  await p.evaluate(() => localStorage.setItem('volume', '0.3'));
  await set({ fullVolume: false }); await new Promise((r) => setTimeout(r, 600));
  ok('switched off: your own 0.3 is left alone', (await vol()) === '0.3', await vol());
});
await run('off from the start', '0.5', { fullVolume: false }, async ({ vol, ok }) => { ok('volume untouched', (await vol()) === '0.5', await vol()); });
if (bad) { console.log(`${bad} FAILED`); process.exit(1); } console.log('ALL PASS');
