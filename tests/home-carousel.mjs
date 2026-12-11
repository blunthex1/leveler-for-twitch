// Home page carousel switch: hidden, its video stopped (paused, muted, no source), frames emptied, late media caught, other pages untouched.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const EXT = new URL('../dist', import.meta.url).pathname;
let pass = 0, fail = 0; const ok = (n, c, i = '') => { (c ? pass++ : fail++); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };
const PAGE = (home) => `<html><body><main><h1>x</h1>${home ? `<div data-a-target="front-page-carousel"><div class="headliner-ad" style="display:none"></div><div class="featured-content-carousel"><video id="vv" src="/m.webm" muted loop autoplay playsinline width="320" height="180"></video></div></div>` : '<div data-testid="carousel"><video id="vv" src="/m.webm" muted loop autoplay playsinline width="320" height="180"></video></div>'}<video id="other" src="/m.webm" muted loop autoplay width="160" height="90"></video></main></body></html>`;
const ctx = await chromium.launchPersistentContext('/tmp/hc' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
await ctx.route(/m\.webm/, (r) => r.fulfill({ contentType: 'video/webm', body: readFileSync('/tmp/q.webm') }));
await ctx.route(/^https:\/\/www\.twitch\.tv\//, (r) => { const u = new URL(r.request().url()); if (u.pathname === '/m.webm') return r.fallback(); return r.fulfill({ contentType: 'text/html', body: PAGE(u.pathname === '/') }); });
const pg = await ctx.newPage(); await pg.goto('chrome://extensions'); await pg.waitForTimeout(400);
const id = await pg.evaluate(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id);
const pop = await ctx.newPage(); await pop.goto(`chrome-extension://${id}/popup.html`);
const KEY = await pop.evaluate(() => Object.keys(window).length && null);
const set = (on) => pop.evaluate(async (v) => { const k = (await chrome.storage.local.get(null)); const key = Object.keys(k).find((x) => /Settings$/.test(x)) || 'levelerSettings'; const cur = k[key] || {}; await chrome.storage.local.set({ [key]: { ...cur, hide: { ...(cur.hide || {}), homeCarousel: v } } }); }, on);
const state = (p) => p.evaluate(() => { const v = document.getElementById('vv'); const c = document.querySelector('[data-testid="carousel"], [data-a-target="front-page-carousel"]'); return { exists: !!v, playing: v ? !v.paused && v.readyState > 1 : false, muted: v?.muted, src: v ? v.getAttribute('src') : null, net: v?.networkState, shown: c ? c.getBoundingClientRect().height > 0 : false, frame: document.querySelector('iframe')?.getAttribute('src') ?? null, otherPlaying: (() => { const o = document.getElementById('other'); return o ? !o.paused : null; })() }; });
const home = await ctx.newPage(); await home.goto('https://www.twitch.tv/'); await home.waitForTimeout(1500);
let s = await state(home);
ok('switch off: carousel shows and its video plays', s.shown && s.playing, JSON.stringify(s));
await set(true); await home.waitForTimeout(1200);
s = await state(home);
ok('switch on: carousel hidden', !s.shown, JSON.stringify(s));
ok('switch on: video paused, muted, source removed', !s.playing && s.muted && s.src === null && s.net === 0, JSON.stringify(s));
ok('switch on: video frame emptied', s.frame === null || s.frame === 'about:blank', String(s.frame));
ok('switch on: videos outside the carousel are left alone', s.otherPlaying === true);
// media the page adds later (a new slide)
await home.evaluate(() => { const c = document.querySelector('[data-testid="carousel"], [data-a-target="front-page-carousel"]'); const v = document.createElement('video'); v.id = 'late'; v.src = '/m.webm'; v.muted = false; v.autoplay = true; v.loop = true; c.append(v); const f = document.createElement('iframe'); f.src = '/frame'; c.append(f); });
await home.waitForTimeout(1500);
const late = await home.evaluate(() => { const v = document.getElementById('late'); const f = document.querySelector('iframe'); return { paused: v.paused, src: v.getAttribute('src'), muted: v.muted, frame: f?.getAttribute('src') }; });
ok('media added later is stopped too', late.paused && late.src === null && late.muted && late.frame === 'about:blank', JSON.stringify(late));
// a page script that tries to play it again
await home.evaluate(() => { const v = document.getElementById('late'); v.src = '/m.webm'; v.muted = false; v.play().catch(() => {}); });
await home.waitForTimeout(1200);
const again = await home.evaluate(() => { const v = document.getElementById('late'); return { paused: v.paused, src: v.getAttribute('src') }; });
ok('playing it again is stopped', again.paused && again.src === null, JSON.stringify(again));
// not on the home page
const other = await ctx.newPage(); await other.goto('https://www.twitch.tv/somewhere'); await other.waitForTimeout(1500);
s = await state(other);
ok('other pages are untouched', s.playing && s.src !== null && s.otherPlaying === true, JSON.stringify(s));
await set(false); await home.reload(); await home.waitForTimeout(1500);
s = await state(home);
ok('switch off again + reload: carousel is back and plays', s.shown && s.playing, JSON.stringify(s));
await ctx.close();
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
