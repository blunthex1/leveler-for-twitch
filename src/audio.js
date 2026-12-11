// Leveler for Twitch: routes the stream's sound through the browser's own audio processing (Web Audio):
//   stream -> compressor (evens out loud/quiet) -> auto volume -> boost -> limiter (no crackling) -> speakers
// Nothing is sent anywhere; this runs entirely in the browser.
import { KEY, PRESETS, sanitize } from './settings.js';

let settings = sanitize(null);
let ctx = null;
let userGestured = false; // the page has had a click/key press, so the browser will allow audio
const hooked = new WeakMap(); // video -> its audio nodes
const active = new Set(); // videos currently hooked, so the loop doesn't have to search the page for them
const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));
const fromDb = (d) => Math.pow(10, d / 20);
const DEBUG = (() => { try { return localStorage.getItem('tvl-debug') === '1'; } catch { return false; } })();

// Created on the first gesture, not at page load: an AudioContext made before then starts suspended, and asking it
// to resume is refused and logged as an error on every page load.
function context() {
  if (!ctx) {
    ctx = new AudioContext();
    // if the browser suspends audio later while a stream plays, wake it again (only once a gesture has happened)
    ctx.addEventListener('statechange', () => { if (ctx.state === 'suspended' && userGestured) ctx.resume().catch(() => {}); });
  }
  return ctx;
}

// Browsers don't allow audio processing until the page has had a user gesture. Taking over a video's sound before
// then would make the stream SILENT, so videos are only hooked once audio is actually running — and resume() is
// never called before a gesture, which is what produced "The AudioContext was not allowed to start".
// The page counts as allowed to play audio once it has had a gesture (ours, or any earlier one in this tab —
// Twitch keeps the same page when you switch channels). Twitch can also autoplay with sound on its own; in that case
// the audio context starts running by itself and we can take over without any gesture.
const audioAllowed = () => userGestured || !!navigator.userActivation?.hasBeenActive;

async function ready() {
  if (!audioAllowed()) return ctx != null && ctx.state === 'running';
  const c = context();
  if (c.state !== 'running') { try { await c.resume(); } catch {} }
  return c.state === 'running';
}

function build(video) {
  for (const old of active) if (!old.isConnected) active.delete(old); // players Twitch removed (the loop that clears them runs only with auto volume on)
  const c = ctx;
  const source = c.createMediaElementSource(video);
  const compressor = c.createDynamicsCompressor();
  const makeup = c.createGain();
  const auto = c.createGain();
  const boost = c.createGain();
  const limiter = c.createDynamicsCompressor();
  limiter.threshold.value = -6; limiter.knee.value = 4; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.1;
  // The compressor-style limiter lets very fast peaks slip through (a test with +12 dB boost reached +0.3 dB), so a
  // final soft-clip guarantees the output never goes above -1 dB (0.89). Below ~-8 dB it changes nothing.
  const clip = c.createWaveShaper();
  const curve = new Float32Array(4097), CEIL = 0.89, KNEE = 0.4;
  for (let i = 0; i < curve.length; i++) { const x = (i / 2048) - 1, a = Math.abs(x);
    curve[i] = Math.sign(x) * (a <= KNEE ? a : KNEE + (CEIL - KNEE) * Math.tanh((a - KNEE) / (CEIL - KNEE))); }
  clip.curve = curve; clip.oversample = '4x';
  const meter = c.createAnalyser(); // level going into auto volume (after compression)
  meter.fftSize = 2048;
  const out = c.createAnalyser(); out.fftSize = 2048; // final level (debug/tests)
  const nodes = { source, compressor, makeup, auto, boost, limiter, clip, meter, out, loud: null, hist: [], autoDb: 0, since: performance.now() };
  // New stream in the same player (a channel change on Twitch, the next video on YouTube): forget what auto volume
  // learned on the last one, instead of starting the new stream at the old stream's boost.
  const fresh = () => { nodes.loud = null; nodes.hist = []; nodes.autoDb = 0; nodes.since = performance.now(); nodes.auto.gain.setTargetAtTime(1, c.currentTime, 0.05); };
  video.addEventListener('loadstart', fresh); video.addEventListener('emptied', fresh);
  hooked.set(video, nodes);
  active.add(video);
  ensureLoop();
  video.dataset.tvlHooked = '1'; // survives the WeakMap losing track if Twitch moves the element
  wire(nodes);
  return nodes;
}

// Each part works on its own: "even out" = the compressor (with its strength); auto volume = its own switch, with its
// limits; boost = always applies when not 0 dB. (They used to all hang off the "even out" switch.)
// Path: source -> [compressor + makeup, if evening out] -> auto volume -> boost -> limiter -> soft ceiling -> speakers
function anyActive() {
  return settings.enabled || settings.autoVolume || settings.boost !== 0;
}
function wire(n) {
  for (const k of ['source', 'compressor', 'makeup', 'auto', 'boost', 'limiter', 'clip']) { try { n[k].disconnect(); } catch {} }
  if (!anyActive()) { // nothing switched on: the sound goes straight out, untouched
    n.source.connect(ctx.destination);
    n.source.connect(n.out); // (measuring only)
    return;
  }
  // evening out: the compressor stage, only when switched on
  let head = n.source;
  if (settings.enabled) {
    const p = PRESETS[settings.strength];
    n.compressor.threshold.value = p.threshold; n.compressor.knee.value = p.knee; n.compressor.ratio.value = p.ratio;
    n.compressor.attack.value = p.attack; n.compressor.release.value = p.release;
    n.makeup.gain.value = fromDb(p.makeup);
    n.source.connect(n.compressor); n.compressor.connect(n.makeup);
    head = n.makeup;
  }
  // auto volume measures whatever it's about to adjust (after evening out, if that's on)
  head.connect(n.meter); head.connect(n.auto);
  if (!settings.autoVolume) { n.auto.gain.setTargetAtTime(1, ctx.currentTime, 0.3); n.autoDb = 0; n.loud = null; n.hist = []; }
  else if (n.autoDb > settings.autoMax || n.autoDb < settings.autoMin) { // limits changed: snap inside them now
    n.autoDb = Math.max(settings.autoMin, Math.min(settings.autoMax, n.autoDb));
    n.auto.gain.setTargetAtTime(fromDb(n.autoDb), ctx.currentTime, 0.1);
  }
  // boost: always applies (0 dB = unchanged); the limiter and ceiling after it stop any clipping
  n.boost.gain.setTargetAtTime(fromDb(settings.boost), ctx.currentTime, 0.05);
  n.auto.connect(n.boost); n.boost.connect(n.limiter); n.limiter.connect(n.clip); n.clip.connect(n.out); n.clip.connect(ctx.destination);
}

// Auto volume: measure how loud the stream is (smoothed over a few seconds) and slowly turn it toward a steady level.
// Silence doesn't count (so it doesn't crank up the volume during a pause). Range set by you (default -12..+18 dB),
// max 1.5 dB per second.
const TARGET = -20, buf = new Float32Array(2048);
function rms(an) { an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / buf.length); }
// Runs only while needed: something is hooked and auto volume is on (or debug readings are wanted). It used to run
// four times a second on every tab forever, searching the page for videos each time.
let loop = null;
function ensureLoop() {
  const needed = active.size > 0 && (settings.autoVolume || DEBUG);
  if (needed && !loop) loop = setInterval(tick, 250);
  else if (!needed && loop) { clearInterval(loop); loop = null; }
}
function tick() {
  for (const v of active) {
    if (!v.isConnected) { active.delete(v); continue; } // Twitch/YouTube removed this player
    const n = hooked.get(v);
    // Twitch often starts a stream muted and unmutes it seconds later (or an ad plays first). Until the first real
    // measurement, keep the 'new stream' fast-settle window open so it starts counting when sound actually flows.
    if (n.loud === null && (v.paused || v.muted)) n.since = performance.now();
    if (settings.autoVolume && !v.paused && !v.muted && v.volume > 0.001) {
      // The player's own volume slider lowers the sound BEFORE it reaches us, so take it back out of the measurement:
      // auto volume judges the stream's real loudness, and your slider stays yours (it used to boost loud streams just
      // because the player was turned down, and quiet streams could then fall under the silence cut-off).
      const level = db(rms(n.meter)) - db(v.volume);
      if (level > -55) {
        // Judge the stream by its LOUDER moments, not its average: keep the last ~8 s of readings and use the level the
        // loudest 20% reach. A loud talker with normal pauses used to average out as "medium" (bursts at -5 dB were
        // judged -15 to -20 dB), so loud streams were barely turned down. Pauses and quiet background don't count now.
        n.hist.push(level); if (n.hist.length > 32) n.hist.shift();
        const sorted = [...n.hist].sort((a, b) => a - b);
        n.loud = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.8))];
        const fresh = performance.now() - n.since < 4000; // a new stream settles quickly, then adjusts steadily
        const want = Math.max(settings.autoMin, Math.min(settings.autoMax, TARGET - n.loud)); // your limits
        // turning DOWN is faster than turning up: too loud is the worse mistake (4 dB/s down, 1.5 dB/s up)
        const step = fresh ? 3 : want < n.autoDb ? 1 : 0.375; // dB per check, 4 checks a second
        n.autoDb += Math.max(-step, Math.min(step, want - n.autoDb));
        n.auto.gain.setTargetAtTime(fromDb(n.autoDb), ctx.currentTime, fresh ? 0.08 : 0.2);
      }
    }
    if (DEBUG) {
      const r = document.documentElement;
      r.dataset.tvlOut = db(rms(n.out)).toFixed(1); r.dataset.tvlAuto = n.autoDb.toFixed(1); r.dataset.tvlLoud = n.loud === null ? '' : n.loud.toFixed(1);
      r.dataset.tvlRaw = db(rms(n.meter)).toFixed(1); r.dataset.tvlVol = v.volume.toFixed(2);
      let pk = 0; for (let i = 0; i < buf.length; i++) pk = Math.max(pk, Math.abs(buf[i])); r.dataset.tvlPeak = db(pk).toFixed(1);
      r.dataset.tvlState = anyActive() ? 'on' : 'bypass'; r.dataset.tvlCtx = ctx.state;
    }
  }
  if (!active.size) ensureLoop();
}

// A plain video file from another server (a Twitch clip) that the page did not mark as cross-origin cannot be run through the audio
// graph: the browser then replaces its sound with SILENCE. Such a video is left alone (its own volume works as usual). Live streams and
// VODs play from blob: addresses (same origin), which is fine. A video that has not picked its source yet is waited for.
function canHook(v) {
  const src = v.currentSrc || v.src;
  if (!src) return !!v.srcObject; // live players (Twitch and Kick use Amazon IVS) hand the video its stream through srcObject and leave the address empty: that is safe to take over
  if (/^(blob|data|mediastream):/i.test(src) || v.crossOrigin !== null) return true;
  try { return new URL(src, location.href).origin === location.origin; } catch { return false; }
}
async function hookAll() {
  if (!anyActive()) return; // nothing switched on means untouched: a video can only be taken over once, so not 'just in case'
  const videos = [...document.querySelectorAll('video')].filter((v) => !hooked.has(v) && !v.dataset.tvlHooked && canHook(v));
  if (!videos.length || !(await ready())) return;
  for (const v of videos) {
    try {
      build(v);
    } catch (e) {
      // a video can only be taken over once; if Twitch reuses an element we may try again, which is harmless
      v.dataset.tvlHooked = '1';
      if (DEBUG) console.warn('[Leveler] could not hook a video:', e && e.name, e && e.message);
    }
  }
}

// New videos (Twitch swaps players when you change channels) are caught by their 'play' event; there used to be a
// watcher on the whole page too, which searched for videos on every page change (dozens a second with chat open).
document.addEventListener('play', () => hookAll(), true);
document.addEventListener('volumechange', () => hookAll(), true); // e.g. Twitch (or auto unmute) turns the sound on
for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, (e) => { if (!e.isTrusted) return; userGestured = true; hookAll(); }, true); // real input only (the extension's own scripted presses don't count)

chrome.storage.local.get(KEY).then((d) => { settings = sanitize(d[KEY]); hookAll(); });
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== 'local' || !ch[KEY]) return;
  settings = sanitize(ch[KEY].newValue);
  for (const v of active) { const n = hooked.get(v); if (n) wire(n); }
  ensureLoop();
  hookAll();
});
