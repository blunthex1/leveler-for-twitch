// Chat top leaderboard (found by its wording), the Chat top check, and the new popup look (search, dots). Usage: node leaderboard.mjs <dist>
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const EXT = process.argv[2]; let fail = 0; const ok = (n, c, i = '') => { if (!c) fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };
const PAGE = `<html><body><section data-test-selector="chat-room-component-layout" class="chat-room"><div class="content"><div class="l1"><div class="l2"><div class="l3"><div class="l4" id="lb"><div id="aL"><button>&lt;</button></div><div id="mid"><div class="ScTransitionBase tw-transition" aria-hidden="false"><span>RiahZombie</span> <span>Cheer to take #3!</span></div></div><div id="aR"><button>&gt;</button></div></div></div></div><div id="msgs" class="chat-scrollable-area__message-container"><span class="chat-line__message">kaylajh7: at this point</span></div></div><textarea data-a-target="chat-input"></textarea></div></section></body></html>`;
let EMPTY = false;
const ctx = await chromium.launchPersistentContext('/tmp/lbt' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
await ctx.route(/twitch\.tv/, (r) => r.fulfill({ contentType: 'text/html', body: EMPTY ? PAGE.replace(/<span>RiahZombie<\/span> <span>Cheer to take #3!<\/span>/, '').replace('class="ScTransitionBase tw-transition"', 'class="tw-transition-group"') : PAGE }));
const pg = await ctx.newPage(); await pg.goto('chrome://extensions'); await pg.waitForTimeout(400);
const id = await pg.evaluate(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id);
await pg.goto(`chrome-extension://${id}/popup.html`); await pg.waitForTimeout(400);
const set = (o) => pg.evaluate((o) => chrome.storage.local.set({ levelerSettings: o }), o);
const disp = (p, i) => p.evaluate((i) => (document.getElementById(i).getClientRects().length ? 'shown' : 'none'), i); // 'none' = not drawn (it or a box around it is hidden)
await set({ hide: { leaderboard: true } }); const p = await ctx.newPage(); await p.goto('https://www.twitch.tv/x'); await p.waitForTimeout(2500);
ok('the whole leaderboard box (arrows included) is hidden, chat and its input stay', (await disp(p, 'lb')) === 'none' && (await disp(p, 'msgs')) !== 'none' && (await p.evaluate(() => document.querySelector('textarea').getClientRects().length > 0)));
const r = await pg.evaluate(async () => { const t = await chrome.tabs.query({ url: 'https://www.twitch.tv/*' }); return await chrome.tabs.sendMessage(t[0].id, { tlTopNow: true }); });
ok('Chat top check reports the box and that it is hidden', /boxes found by the wording "... to take #N": 1/.test(r) && /\(hidden\)/.test(r) && /class="l2"/.test(r), r);
await set({ hide: {} }); await p.waitForTimeout(800); ok('switch off: the box shows again', (await disp(p, 'lb')) !== 'none');
// empty slide: no wording at the moment, the box is still found by its shape
EMPTY = true; const p2 = await ctx.newPage(); await set({ hide: { leaderboard: true } }); await p2.goto('https://www.twitch.tv/y'); await p2.waitForTimeout(2500);
ok('empty leaderboard (between slides) is hidden too', (await disp(p2, 'lb')) === 'none' && await p2.evaluate(() => document.getElementById('msgs').getClientRects().length > 0)); EMPTY = false;
// chat box buttons
const PAGE2 = '<html><body><button id="em" data-a-target="emote-picker-button">e</button><div id="row" data-test-selector="chat-input-buttons-container"><button>g</button><button>Chat</button></div><textarea id="ta" data-a-target="chat-input"></textarea></body></html>';
await ctx.route(/twitch\.tv\/box/, (r) => r.fulfill({ contentType: 'text/html', body: PAGE2 }));
await set({ hide: { emoteBtn: true, chatButtons: true } }); const p3 = await ctx.newPage(); await p3.goto('https://www.twitch.tv/box'); await p3.waitForTimeout(1500);
ok('chat box: Emote picker button and the bottom buttons row hidden, the text box stays', (await disp(p3, 'em')) === 'none' && (await disp(p3, 'row')) === 'none' && (await disp(p3, 'ta')) !== 'none');
await set({ hide: { emoteBtn: true } }); await p3.reload(); await p3.waitForTimeout(1200); ok('each switch works alone', (await disp(p3, 'em')) === 'none' && (await disp(p3, 'row')) !== 'none');
// popup
await set({ fullVolume: true, hide: { leaderboard: true } }); await pg.reload(); await pg.waitForTimeout(500);
ok('popup: dot on a changed setting, none on an unchanged one', await pg.evaluate(() => document.getElementById('fullVolume').closest('.row').classList.contains('chg') && !document.getElementById('enabled').closest('.row').classList.contains('chg')));
await pg.fill('#q', 'leaderboard'); await pg.waitForTimeout(200);
ok('popup: search finds the leaderboard switch from any tab', await pg.evaluate(() => [...document.querySelectorAll('.hrow')].some((r) => r.offsetParent !== null && /leaderboard/i.test(r.textContent))));
await pg.fill('#q', ''); await pg.waitForTimeout(200);
ok('popup: clearing the search returns to one tab', await pg.evaluate(() => [...document.querySelectorAll('[data-panel]')].filter((x) => !x.hidden).length === 1));
await pg.screenshot({ path: '/tmp/twt/popup.png' });
console.log(fail ? fail + ' FAILED' : 'ALL PASS'); await ctx.close(); process.exit(fail ? 1 : 0);
