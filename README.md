# Leveler for Twitch 1.4.6

**Bug fixes (same version):** Auto unmute no longer undoes a mute you press yourself (button, volume slider or the "m" key), also on a stream that started with sound; a mute by Twitch itself is still undone. A left bar you opened yourself stays open when you change another setting. A language or sort changed in the popup while the previous choice is still being picked is no longer lost. When the user menu has no "Labeled Content" entry it is tried again after an hour instead of on every page. Theatre mode no longer switches in and out when Twitch is shown in another language. A Leveler for Kick settings file is refused. Clicking a tab while searching shows the whole tab. Test: `bug-review`.

**1.4.6:** New **Chat box: Emote picker button** and **Chat box: bottom buttons row** switches. New **Chat top: leaderboard (bits / gifted subs)** hide switch (the rotating box at the top of chat with "Cheer to take #3!"). Twitch has no stable hook for it, so it is found by that wording (and by "leaderboard" in a class or test id inside chat) and the box around it is hidden; a **Chat top check** button (Tools tab) lists what it finds. The popup has the new card look: a search box across all tabs, a pill tab bar, a dot on every setting changed from the default, chips for languages.

**Popup layout (same version):** the tabs are now Audio, Player, Browse (sort, language filter, labeled content), Hide and Tools (settings file backup plus the Run check buttons). On every setting with a drop-down the name and explanation sit above the menu, which takes the full width. An old saved tab name opens Audio.

**1.4.5:** New **Start streams at 100% volume** switch at the top of the Audio tab (off by default, separate from the other audio settings). Twitch keeps the player volume in the page's site data (`volume`, 0 to 1) and reads it when the player starts, so the extension writes 1 there as the page loads; the player itself then starts at 100% and its slider shows it. Nothing touches the playing video, so no unmute errors and no random mutes. It applies when a page loads (switching it on mid-stream takes effect on the next reload). What was saved before is kept and put back when you switch it off (a volume you picked yourself afterwards is left alone). Also a read-only **Storage check** button (Tools tab) that lists the volume / mute / player entries, cookie names and IndexedDB names for the open page, with a Copy button. Mock-tested only. **Fix:** a plain video file from another server (a Twitch clip) is no longer run through the audio processing: the browser replaces the sound of such a video with silence once it is taken over, which showed as sound until the first click and none after. Live streams and VODs (blob: sources) are processed as before. (tests/clip-silence.mjs fails on the old code.)

**1.4.4:** New **Sort by** setting (off by default; pick Recommended For You, Viewers (High to Low), Viewers (Low to High) or Recently Started). On the main /directory page, category pages and /directory/all it opens the "Sort by" list invisibly (`button#browse-sort-drop-down`), picks that entry and closes it, on every new page. If the button already shows the wanted sort nothing is opened, a sort you pick by hand afterwards is left alone, and it never uses the sort list and the language list at the same time. A "Sort check" Run button in the popup shows each step with timings and a Copy button. Built from DevTools copies of the button; the list entries are found by their text. Mock-tested only.

**1.4.3:** New **Language filter** setting (off by default; tick one or several languages in the popup list). On browse and category pages (`/directory/category/…`, `/directory/game/…`, `/directory/all`) it opens the "Language" filter invisibly, ticks that language, and closes it. Twitch keeps the choice in the page's site data, so it is done once; a marker in the same site data records it, which means a browser that clears site data on exit gets the filter picked again next time. A choice you make by hand afterwards is not overridden, and changing the setting unticks the old language and ticks the new one. A "Language filter check" Run button in the popup shows each step with a Copy button. Built from DevTools copies of the filter button and list; mock-tested only.

**1.4.2:** Four additions, the same ones Leveler for Kick got in 1.0.6. (1) **Left bar** is now a choice: Show (as Twitch has it), Collapse to icons (presses Twitch's own collapse arrow once when a page loads, so a bar you open yourself stays open) or Hide completely (what the old "Whole left bar" switch did; an old setting or settings file with it on becomes "Hide completely"). (2) **Accept the mature warning**: presses "Start Watching" on the "intended for mature audiences" overlay for you, each time Twitch asks (it asks per stream when you aren't logged in). It only presses that button, never "Not now", only while the switch is on, and gives up after 3 tries per prompt. Off by default. (3) New hide option **Recent Recaps row** (home and browse pages): finds the section by its heading and hides all of it. (4) **Show labeled content** (off by default): Twitch hides streams with content labels until "Hide Labeled Content" (user menu > Labeled Content) is switched off, and keeps that choice on its side (nothing in cookies or page storage changes, so it can't be set directly). With this on, the first Twitch page of the day (and turning the switch on) opens the user menu invisibly, turns "Hide Labeled Content" off if it is on, closes the menu and reloads the page once, because Twitch only applies it after a reload. It shows a short note before that reload, never reloads twice within 10 minutes, and does nothing if the switch is already off or the menu has no Labeled Content entry (for example when logged in). Built from DevTools copies of the menu markup; not tested on the real site. A "Try labeled-content check now" button in the popup runs the check on the open Twitch tab and shows what it found at each step (menu, entry, switch, result). If Twitch's site data is cleared (for example Brave clearing it when closed), the check runs again on the next Twitch page instead of waiting for the day to pass. Tested on mock pages only. The collapse arrow is matched on its real markup (`data-a-target="side-nav-arrow"`, label "Collapse Side Nav", from a DevTools copy). **Not verified on real Twitch:** the mature overlay is matched by Twitch's wording ("Start Watching") and likely attribute names (I had no copy of that markup); if it does nothing, send the element's HTML from DevTools.

**1.4.1:** New hide option "Home page carousel (and stops its video)": hides the front-page carousel (headliner ad and featured stream) and also stops everything inside it: videos and audio are paused, muted and cut off from their source, frames are emptied, and anything the page adds or restarts later is stopped again. Off by default. Once stopped it stays stopped until the page is reloaded. Built from a DevTools copy of the carousel markup; not tested on the real site.

**1.4.0:** version number only; the code is the same as 1.3.15.

**1.3.15:** another full check. The page watcher now stops polling once auto theatre / auto unmute have finished on a channel (it kept polling every second), and restarts when you switch channels. No behaviour changes.


**1.3.14:** Auto unmute tries to unmute straight away again (1.3.12 waited for a click, which brought back "Click to unmute"). If the browser refuses and pauses the stream, it puts the mute back, resumes, and retries after your first click.


**1.3.13:** new hide switch **Video ad panel above chat** (the small ad Twitch shows over the chat column). It only hides the panel; the ad break itself still runs.


**1.3.12:** undid 1.3.11 (it started audio before a click and made the browser log "AudioContext was not allowed to start"); the browser needs one click or key press on the page before any extension can process sound. Auto unmute now waits for that first click too, because unmuting earlier makes the browser pause the stream.


**1.3.11:** the volume controls now start working as soon as Twitch is playing with sound, without you having to click the player first (after a refresh nobody had clicked yet, so the extension waited).


**1.3.10:** auto volume now settles quickly when a stream starts muted (or after an ad) and is unmuted later; before, the quick-settle window ran out while muted and it crept at 1.5 dB per second.


**1.3.9:** fixed auto unmute (1.3.8 gave up if Twitch muted the stream after it had started playing unmuted).


**1.3.8:** full check. The page watcher now runs only while a switch that needs it is on (it ran constantly before), tip-popup scanning is throttled, auto unmute stops after sound is on (so a mute you press yourself is left alone), and switching quality back to Auto removes the setting this extension wrote.


**1.3.7:** the popup is split into Audio / Player / Hide / Backup tabs; new **Auto unmute** switch (clicks Twitch's own unmute button when a stream starts muted — browsers may ignore it until you've clicked on the page).


**1.3.6:** auto theatre mode now waits for the video to load and retries for up to 25 s, fixing the first stream after a browser restart; exported settings files include the date and time in their name.


**1.3.5:** video-page and theatre-button detection made broader (any theatre/theater button, or a video player element).


**1.3.4:** new hide switches (View on IGDB, top header bar on video pages), a broader Follow selector (category-page heart button), and **Auto theatre mode**, which clicks Twitch's theatre button once per channel when a stream opens. Untested on live Twitch.


**1.3.3:** Export / Import buttons in the popup save all settings to a JSON file and load them back (imports are checked and cleaned before use).


**1.3.2:** the "Tip pop-ups in chat" switch now targets Twitch's chat callout container directly (found from your Inspect screenshot), so the animated-emotes tip hides.


**1.3.1:** the hide list now also covers the whole left bar, video overlays from Twitch extensions, banners at the top of chat (drops, sub offers), tip pop-ups in chat (animated emotes), and the Log in / Sign up buttons. These selectors are best guesses made without access to live Twitch, so some may need adjusting.

Evens out Twitch stream volume, so you don't keep reaching for the volume control.
Works without logging in to Twitch. Sends nothing anywhere — all processing happens in your browser.

## Install (Brave/Chrome)

1. Unzip this folder somewhere permanent (the browser loads it from there; moving it later removes the extension).
2. **Brave/Chrome:** `brave://extensions` → **Developer mode** → **Load unpacked** → pick the `leveler-for-twitch`
   folder. **Firefox:** `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → pick `manifest.json`
   in the `leveler-for-twitch-firefox` folder (temporary add-ons are removed when Firefox restarts; for a permanent
   install, sign it as an unlisted add-on at addons.mozilla.org).
3. Open a Twitch stream. If it was already open, reload the tab.

## Controls (toolbar icon)

- **Stream quality** (new in 1.3.0) — Auto (Twitch decides, the default), Source, 1080p60, 720p60, 720p, 480p, 360p or 160p.
  Sets Twitch's own saved quality choice before the player starts, so it applies when a stream loads or you reload;
  Twitch uses the nearest quality if the stream doesn't offer the one you picked.
- **Hide buttons** (new in 1.3.0) — switches for Bits, Channel points, Subscribe, Gift a sub, Follow, Clip, Raid banners,
  Prime/Turbo promos, Recommended channels, and Chat. All off by default. They use Twitch's own data attributes and
  labels, which Twitch can change; if one stops working after a Twitch update, tell me and it's a one-line CSS fix (`src/hide.css`).

- **Even out the volume** — the main switch. Quiets loud moments, lifts quiet ones.
- **Strength** — Light / Medium / Strong. Deliberately very gentle, matching Focus for YouTube: earlier scales
  sounded over-processed, so the whole scale moved down twice and what was once the gentlest setting is now Strong.
  At this gentleness the three steps differ mainly in overall level (about 2 dB apart); the evening-out difference
  between them is small. **For sheer loudness use Boost, not a higher strength** — strength only evens out the gap
  between loud and quiet.
- **Auto volume** — slowly turns the whole stream up if it's quiet, down if it's loud (at most 1.5 dB per second,
  ignoring silence). Good when different streamers have very different levels.
  - **Most it may turn up / down** — two sliders limiting how far it goes (defaults +18 / −12 dB). Lowering a limit
    while auto volume is already past it snaps to the new limit at once.
- **Boost** — volume above or below 100%, from −24 dB (about 6%) to +24 dB (about 1585%). 0 dB leaves it unchanged.

Nothing can clip or crackle: a limiter and a soft ceiling keep the output at or below −1 dB however high you push
boost. Twitch's own volume slider keeps working as normal on top of all this.

## Changes in 1.2.3 (Brave/Chrome; Firefox to follow)
- Fixed: auto volume barely turned loud streams down. It averaged the level including pauses, so a loud talker with
  normal gaps between sentences was judged "medium": speech peaking at -5 dB was judged -15 to -20 dB and only turned
  down 2-4 dB. It now judges a stream by its louder moments (the level the loudest 20% of the last ~8 s reach), so
  pauses and quiet background don't count; the same loud talker is now turned down the full default -12 dB within
  2 seconds.
- Auto volume now turns DOWN faster than it turns up (4 dB/s down, 1.5 dB/s up): too loud is the worse mistake.
- Found while testing: the test streams were much quieter than real ones (ffmpeg's tone generator runs at about 1/8
  of full volume), so the earlier "loud" test stream sat below the target and a genuinely loud stream was never
  tested. `tests/loud-talker.mjs` now uses a realistically loud, speech-like stream.

## Changes in 1.2.2 (Brave/Chrome; Firefox to follow)
- Fixed: auto volume boosted streams that didn't need it and missed ones that did.
  - The player's volume slider lowers the sound before the extension hears it, so auto volume was judging the stream
    after your volume setting: with the player turned down, a loud stream looked quiet and got boosted (measured
    +13.5 dB on a loud stream at 25% player volume), and a quiet one could drop under the silence cut-off and never
    be boosted. It now takes the player volume back out and judges the stream's real loudness: the same stream gets
    the same correction at any player volume (loud +1.9 dB, quiet +18 dB, at both 25% and 100%).
  - It carried over between streams: the player is reused on a channel change, so a loud stream after a quiet one
    started boosted (+15.8 dB). It now starts fresh on every new stream.
  - A new stream settles within about a second, instead of creeping at 1.5 dB/s for 10+ s; then it stays slow and
    steady.
- Test: `tests/auto-volume.mjs` (loud/quiet at 25% and 100% player volume, and switching streams).

## Changes in 1.2.1 (Brave/Chrome; Firefox to follow)
- Fixed: every control only worked while "Even out the volume" was on. Now each works on its own: Even out = the
  compressor and its strength; Auto volume = its own switch and limits; Boost = always applies when not 0 dB. Boost
  alone still can't clip.

## Changes in 1.2.0 (Brave/Chrome; Firefox to follow)
- Auto volume limits: two sliders for the most it may turn a stream up (0 to +24 dB) and down (0 to −24 dB).

## Changes in 1.1.1 (Brave/Chrome; Firefox to follow)
- Faster: no longer searches the page for videos on every page change, which happened dozens of times a second with
  Twitch chat open (each new video announces itself when it starts playing instead). Its 4-times-a-second loop
  now only runs while auto volume needs it.
- Switching the main toggle off now also stops new streams from being taken over (it used to still take them over in
  pass-through mode).

## Changes in 1.1.0
- Much gentler strength scale, matching Focus for YouTube's Audio tab (the previous one still sounded
  over-processed). Your saved choice still works; only what each name does has changed.

## Changes in 1.0.0 (first release)
- Firefox build added (Firefox 115+); only the manifest differs from the Brave/Chrome one.
- See `UPDATING.md` for changing the presets or fixing it if Twitch changes its player.

## Changes in 0.2.0

- Gentler strength scale: the old one was too aggressive, so every step moved down one and the old Strong (which
  flattened everything) was dropped. Your saved choice still works; only what each name does has changed.
- Boost can now go below 100% as well as above (−24 to +24 dB).
- Fixed two errors in the extensions error list: "The AudioContext was not allowed to start" (it no longer asks the
  browser for audio before you've clicked) and "could not hook a video" (a stream is never taken over twice, and any
  remaining failure is only logged in debug mode, with a readable message).
- Matches Focus for YouTube's colours.

## Notes

- Works on `twitch.tv` and embedded Twitch players only.
- Audio is only taken over once your browser allows the page to play sound (usually your first click on the page),
  or if Twitch is already playing sound on its own. Until then the stream plays normally — never silent.
- Permissions: storage (your settings) and Twitch. No network access of any kind.
- Troubleshooting: set `localStorage.setItem('tvl-debug','1')` in the Twitch tab's console for detailed logging.
