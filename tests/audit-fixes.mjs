// Audit fixes: each hide switch (tips, recaps) un-hides only its own elements; the Storage check shows cookie NAMES, never values. Usage: node tests/_template.mjs <abs path to dist>
import { chromium } from '/home/claude/.npm-global/lib/node_modules/playwright/index.mjs';
const [, , EXT] = process.argv;
let bad = 0; const ok = (name, cond, info = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${info}`); if (!cond) bad++; };

// 1. real extension in a throwaway Chromium profile (the autoplay flag lets media play without a click)
const ctx = await chromium.launchPersistentContext('/tmp/tpl' + Date.now(), { headless: true, channel: 'chromium',
  args: ['--autoplay-policy=no-user-gesture-required', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });

const PAGE = `<html><body><main><div class="callout" id="tip"><span>This can be disabled in settings</span><button>OK</button></div><section id="rc"><h2>Recent Recaps</h2><div class="preview-card-carousel"></div></section></main></body></html>`;
await ctx.route(/twitch\.tv\//, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: PAGE }));
const ext = await ctx.newPage(); await ext.goto('chrome://extensions'); await ext.waitForTimeout(400);
const id = await ext.evaluate(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id);
await ext.goto(`chrome-extension://${id}/manifest.json`);
const set = (h) => ext.evaluate((h) => chrome.storage.local.set({ levelerSettings: { hide: h } }), h);
await set({ tips: true, recaps: true });
const p = await ctx.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
await p.goto('https://www.twitch.tv/directory'); await p.waitForTimeout(1500);
const vis = () => p.evaluate(() => ({ ev: getComputedStyle(document.getElementById('tip')).display, fc: getComputedStyle(document.getElementById('rc')).display }));
let v = await vis(); ok('both switches on: tip and recaps hidden', v.ev === 'none' && v.fc === 'none', JSON.stringify(v));
await set({ tips: false, recaps: true }); await p.waitForTimeout(800);
v = await vis(); ok('tips switched off: tip is back, recaps stay hidden', v.ev !== 'none' && v.fc === 'none', JSON.stringify(v));
await set({ tips: false, recaps: false }); await p.waitForTimeout(800);
v = await vis(); ok('both off: everything shown', v.ev !== 'none' && v.fc !== 'none', JSON.stringify(v));
await p.evaluate(() => { document.cookie = 'sessiontoken=SECRETVALUE123; path=/'; });
const [tab] = [p]; await p.bringToFront();
const rep = await ext.evaluate(async () => { const [t] = await chrome.tabs.query({ url: 'https://www.twitch.tv/*' }); return await chrome.tabs.sendMessage(t.id, { tlStoreNow: true }); });
ok('Storage check lists the cookie name', /sessiontoken/.test(rep), '');
ok('Storage check never shows the cookie value', !/SECRETVALUE123/.test(rep), '');
ok('no page errors', errors.length === 0, errors.join('; '));
await ctx.close(); if (bad) { console.log(`${bad} FAILED`); process.exit(1); } console.log('ALL PASS');
