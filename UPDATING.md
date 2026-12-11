# Updating Leveler for Twitch

Standalone — no upstream project to track. It uses only the browser's own audio processing and Twitch's standard
`<video>` element, so it needs updating far less often than a YouTube/Twitch *layout* extension would.

## If it stops working

1. `brave://extensions` → Leveler for Twitch → **Errors**.
2. For detail, open a Twitch tab's console and run `localStorage.setItem('tvl-debug','1')`, then reload. The
   extension then logs why a stream couldn't be taken over, and writes its live readings onto the page
   (`data-tvl-out`, `-peak`, `-auto`, `-state`, `-ctx` on `<html>`), which the tests also read.
3. The usual cause of a sudden break is Twitch changing how it builds its player. Everything that touches Twitch's
   page is in `src/audio.js`: `document.querySelectorAll('video')` and the `play` / MutationObserver hooks. There
   are no CSS selectors or Twitch-specific class names to go stale.

## Changing the sound

- **Strength presets** live in `src/settings.js` (`PRESETS`). They're plain Web Audio DynamicsCompressor values.
  Lower `threshold` lifts quiet parts more; higher `ratio` evens out more; `makeup` sets the overall level.
- **Auto volume** is in `src/audio.js`: `TARGET` (the level it aims for), the ±18/−12 dB range, and the 1.5 dB/s
  limit on how fast it moves.
- **The ceiling** (limiter + soft clip) is in `build()`. Don't raise `CEIL` above ~0.89 or loud boosted streams will
  clip.

After any change: `node tools/build.mjs` then `node tests/audio.mjs` — it plays real test audio through the
extension and measures the result, so it catches a preset that doesn't do what it claims. Bump the version in
`manifest.json` **before** building, and check the version inside the finished zip.

If `/tmp/loudquiet.webm` or `/tmp/quiet.webm` are missing, regenerate them with the ffmpeg commands in `TODO.md`.

## Firefox

`node tools/build.mjs` then `node tools/build-firefox.mjs`. Only the manifest differs (its own add-on ID, a minimum
Firefox version instead of a Chrome one). Firefox 115+.
