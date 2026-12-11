// Home page carousel: CSS hides it (hide.css); this also stops everything inside it, so nothing loads, shows or plays
// behind the hiding: videos and audio are paused, muted and cut off from their source, frames are emptied.
// Works only while the switch is on, and also catches media the page adds later.
export function homeStopper(selector) {
  let on = false, timer = null, obs = null;
  const MEDIA_EVENTS = ['play', 'playing', 'loadstart', 'loadedmetadata', 'canplay'];
  const inside = (n) => !!(on && n && n.closest && n.closest(selector));
  function stopMedia(m) {
    try {
      m.autoplay = false; m.preload = 'none'; m.muted = true; m.volume = 0; m.pause();
      if (m.hasAttribute('src')) m.removeAttribute('src');
      if (m.srcObject) m.srcObject = null;
      if (m.networkState !== 0) m.load(); // aborts a download in progress (not called on an empty player, so no loop)
    } catch {}
  }
  function stopFrame(f) { try { if (f.src && f.src !== 'about:blank') f.src = 'about:blank'; } catch {} }
  function sweep() {
    timer = null;
    if (!on) return;
    for (const c of document.querySelectorAll(selector)) {
      for (const m of c.querySelectorAll('video, audio')) stopMedia(m);
      for (const f of c.querySelectorAll('iframe')) stopFrame(f);
    }
  }
  const later = () => { if (!timer) timer = setTimeout(sweep, 150); };
  const onMedia = (e) => { if (inside(e.target)) stopMedia(e.target); };
  return function set(want) {
    if (want === on) { if (on) sweep(); return; }
    on = want;
    if (on) {
      for (const t of MEDIA_EVENTS) document.addEventListener(t, onMedia, true);
      obs = new MutationObserver(later);
      obs.observe(document.documentElement, { childList: true, subtree: true });
      sweep();
    } else {
      for (const t of MEDIA_EVENTS) document.removeEventListener(t, onMedia, true);
      obs?.disconnect(); obs = null;
      if (timer) { clearTimeout(timer); timer = null; }
    }
  };
}
