// Volume check (popup button -> tlVolNow): reports the setting, the saved volume, the video and the slider. Usage: node volume-check.mjs <dist>
import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
const [, , EXT] = process.argv;
let bad = 0; const ok = (n, c, i = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${i}`); if (!c) bad++; };
const ctx = await chromium.launchPersistentContext('/tmp/vc' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
await ctx.route(/twitch\.tv\//, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<div data-a-target="video-player"><video muted></video></div><input data-a-target="player-volume-slider" type="range" min="0" max="1" step="0.01" value="0.5">' }));
const ext = await ctx.newPage(); await ext.goto('chrome://extensions'); await ext.waitForTimeout(400);
const id = await ext.evaluate(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id);
await ext.goto(`chrome-extension://${id}/manifest.json`);
await ext.evaluate(() => chrome.storage.local.set({ levelerSettings: { fullVolume: true } }));
const p = await ctx.newPage(); await p.goto('https://www.twitch.tv/somechannel'); await p.waitForTimeout(1000);
const ask = () => ext.evaluate(async () => { const tabs = await chrome.tabs.query({ url: 'https://www.twitch.tv/*' }); return chrome.tabs.sendMessage(tabs[0].id, { tlVolNow: true }); });
const r = await ask(); console.log(r.split(' > ').join('\n'));
ok('setting on', /is on/.test(r)); ok('saved volume 1', /what Twitch starts at\): 1 >/.test(r)); ok('video found', /video volume/.test(r)); ok('slider found', /slider reads 0\.5/.test(r));
await ext.evaluate(() => chrome.storage.local.set({ levelerSettings: { fullVolume: false } })); await p.waitForTimeout(500);
const r2 = await ask(); ok('after off: setting off, saved volume put back', /is off/.test(r2) && /not saved/.test(r2.split(' > ')[1]), r2.split(' > ')[1]);
// popup page loads with Volume check first
const pp = await ctx.newPage(); await pp.goto(`chrome-extension://${id}/popup.html`);
const names = await pp.evaluate(() => [...document.querySelectorAll('.lab b')].map((b) => b.textContent)); ok('popup order', names.join('|') === 'Chat top check|Volume check|Storage check|Sort check|Language filter check|Labeled-content check', names.join('|'));
await ctx.close(); if (bad) { console.log(bad + ' FAILED'); process.exit(1); } console.log('ALL PASS');
