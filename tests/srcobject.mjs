// A live player that gives its video a stream through srcObject (empty src / currentSrc, as Amazon IVS does on Twitch and Kick) MUST be taken over
// by the leveler; before this was fixed such a video was skipped and no audio setting did anything. A plain cross-origin file is still left alone.
// Usage: node srcobject.mjs <dist> <host>   (www.twitch.tv or kick.com)
import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
const [, , EXT, HOST] = process.argv;
let bad = 0; const ok = (n, c, d = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${d}`); if (!c) bad++; };
const ctx = await chromium.launchPersistentContext('/tmp/so' + Date.now(), { headless: true, channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
await ctx.route(new RegExp(HOST.replace(/\./g, '\\.') + '/'), (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<video id="live" muted></video><video id="file" src="https://assets.example.net/clip.mp4" muted></video>' }));
await ctx.route(/assets\.example\.net/, (r) => r.fulfill({ status: 404, body: '' }));
const p = await ctx.newPage(); await p.goto(`https://${HOST}/x`); await p.waitForTimeout(800);
await p.evaluate(async () => {
  const ac = new AudioContext(); const o = ac.createOscillator(); const d = ac.createMediaStreamDestination(); o.connect(d); o.start();
  const v = document.getElementById('live'); v.srcObject = d.stream; await v.play().catch(() => {});
});
await p.mouse.click(5, 5); await p.waitForTimeout(1500);
const taken = await p.evaluate(() => ['live', 'file'].map((id) => { try { new AudioContext().createMediaElementSource(document.getElementById(id)); return false; } catch (e) { return e.name === 'InvalidStateError'; } }));
ok('video with a srcObject and no src is taken over', taken[0] === true, JSON.stringify(taken));
ok('plain cross-origin file is still left alone', taken[1] === false, JSON.stringify(taken));
await ctx.close(); if (bad) { console.log(bad + ' FAILED'); process.exit(1); } console.log('ALL PASS');
