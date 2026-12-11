// A cross-origin plain video (Twitch clip) must NOT be run through the audio graph (the browser would silence it); a blob: video still is.
import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
const [, , EXT, HOST] = process.argv;
let bad = 0; const ok = (n, c, d = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${d}`); if (!c) bad++; };
const ctx = await chromium.launchPersistentContext('/tmp/cs' + Date.now(), { headless: true, channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
await ctx.route(new RegExp(HOST.replace(/\./g, '\\.') + '/'), (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<video id="clip" src="https://assets.example.net/clip.mp4" muted></video><video id="live" muted></video>' }));
await ctx.route(/assets\.example\.net/, (r) => r.fulfill({ status: 404, body: '' }));
const p = await ctx.newPage(); await p.goto(`https://${HOST}/x/clip/abc`); await p.waitForTimeout(1200);
await p.evaluate(() => { const l = document.getElementById('live'); const b = new Blob([new Uint8Array(10)], { type: 'video/mp4' }); l.src = URL.createObjectURL(b); });
await p.mouse.click(5, 5); await p.waitForTimeout(1500);
const taken = await p.evaluate(() => ['clip', 'live'].map((id) => { try { new AudioContext().createMediaElementSource(document.getElementById(id)); return false; } catch (e) { return e.name === 'InvalidStateError'; } }));
ok('cross-origin clip file is left alone (not hooked)', taken[0] === false, JSON.stringify(taken));
ok('blob: video is still hooked', taken[1] === true, JSON.stringify(taken));
await ctx.close(); if (bad) { console.log(`${bad} FAILED`); process.exit(1); } console.log('ALL PASS');
