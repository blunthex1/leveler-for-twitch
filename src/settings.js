// Settings, shared by the content script and the popup.
export const KEY = 'levelerSettings';
export const PRESETS = {
  // DynamicsCompressor values: threshold/knee in dB, ratio, attack/release in seconds, makeup gain in dB.
  // Deliberately very gentle, matching Focus for YouTube: after listening tests each earlier scale sounded
  // over-processed, so the whole scale moved down twice and what was once the gentlest setting is now Strong.
  // At this gentleness the steps differ mainly in overall level — for sheer loudness use Boost, not a higher
  // strength. Strength only evens out the gap between loud and quiet.
  light: { threshold: -29, knee: 30, ratio: 1.8, attack: 0.012, release: 0.35, makeup: 1.5 },
  medium: { threshold: -32, knee: 30, ratio: 2.1, attack: 0.01, release: 0.3, makeup: 2.2 },
  strong: { threshold: -35, knee: 30, ratio: 2.5, attack: 0.01, release: 0.3, makeup: 3 },
};
// Twitch buttons/areas that can be hidden. Each is opt-in; CSS for them lives in src/hide.css, keyed on html[tl-<key>].
export const HIDE = {
  bits: 'Bits button', points: 'Channel points', subscribe: 'Subscribe button', gift: 'Gift a sub',
  follow: 'Follow button', clip: 'Clip button', raids: 'Raid banners', prime: 'Prime / Turbo promos',
  recommended: 'Recommended channels (left bar)', chat: 'Chat',
  overlay: 'Video overlays (extensions)', highlights: 'Chat top banners (drops, sub offers)', leaderboard: 'Chat top: leaderboard (bits / gifted subs)', emoteBtn: 'Chat box: Emote picker button', chatButtons: 'Chat box: bottom buttons row (settings, Chat)', tips: 'Tip pop-ups in chat (e.g. animated emotes)', login: 'Log in / Sign up buttons',
  igdb: 'View on IGDB button', chatad: 'Video ad panel above chat', header: 'Top header bar (on video pages)', homeCarousel: 'Home page carousel (and stops its video)', recaps: 'Recent Recaps row (home and browse pages)',
};
// 'auto' leaves Twitch alone; the rest are Twitch's own quality ids ('chunked' = Source).
export const QUALITIES = { auto: 'Auto (Twitch decides)', chunked: 'Source', '1080p60': '1080p60', '720p60': '720p60', '720p': '720p', '480p': '480p', '360p': '360p', '160p': '160p' };
// Left bar: shown as Twitch has it, collapsed to its icon strip (Twitch's own collapse arrow), or hidden completely.
export const SIDEBAR = { show: 'Show (as Twitch has it)', collapse: 'Collapse to icons', hide: 'Hide completely' };
// Language filter on browse/category pages: the names are the ones in Twitch's own Language list (none ticked = leave it alone).
export const LANGS = ['English', 'Bahasa Indonesia', 'Català', 'Dansk', 'Deutsch', 'Español', 'Français', 'Italiano', 'Magyar', 'Nederlands', 'Norsk', 'Polski', 'Português', 'Română', 'Slovenčina', 'Suomi', 'Svenska', 'Tagalog', 'Tiếng Việt', 'Türkçe', 'Čeština', 'Ελληνικά', 'Български', 'Русский', 'Українська', 'العربية', 'मानक हिन्दी', 'ภาษาไทย', '中文', '日本語', '한국어', 'American Sign Language', 'Other'];
// "Sort by" on browse / category pages: the names are the ones in Twitch's own list ('' = leave it alone).
export const SORTS = { '': 'Off (leave it alone)', 'Recommended For You': 'Recommended For You', 'Viewers (High to Low)': 'Viewers (High to Low)', 'Viewers (Low to High)': 'Viewers (Low to High)', 'Recently Started': 'Recently Started' };
// Popup accent purple (dark theme only; [name, fill, text colour]): cosmetic, changes nothing on the page.
export const ACCENTS = { a: ['A: Twitch purple', '#9147ff', '#bf94ff'], b: ['B: Softer', '#8147e8', '#b48cf5'], c: ['C: Calm', '#7140cc', '#a883e6'], d: ['D: Muted', '#6236b0', '#9a78d6'] };
export const DEFAULTS = { accent: 'b', sort: '', languages: [], sidebar: 'show', autoMature: false, showLabeled: false, autoTheatre: false, autoUnmute: false, fullVolume: false, hide: {}, quality: 'auto', enabled: true, strength: 'medium', boost: 0, autoVolume: false, autoMin: -12, autoMax: 18 };
export function sanitize(s) {
  const o = { ...DEFAULTS, ...(s && typeof s === 'object' ? s : {}) };
  o.enabled = o.enabled !== false;
  if (!PRESETS[o.strength]) o.strength = DEFAULTS.strength;
  o.boost = Math.max(-24, Math.min(24, Math.round(Number(o.boost) || 0)));
  o.accent = ACCENTS[o.accent] ? o.accent : 'b';
  o.autoVolume = o.autoVolume === true;
  o.fullVolume = o.fullVolume === true; // start streams at 100% volume (written into Twitch's saved volume at page start)
  // how far auto volume may turn the stream down / up (dB)
  o.autoMin = Math.max(-24, Math.min(0, Math.round(Number(o.autoMin ?? DEFAULTS.autoMin) || 0)));
  o.autoMax = Math.max(0, Math.min(24, Math.round(Number(o.autoMax ?? DEFAULTS.autoMax) || 0)));
  // the old on/off hide option for the whole left bar (hide.sidebar) becomes 'hide'
  o.sidebar = s && SIDEBAR[s.sidebar] ? s.sidebar : (s && s.hide && s.hide.sidebar === true ? 'hide' : 'show');
  // a list of languages (an older single-language setting becomes a list of one)
  const lang = Array.isArray(s && s.languages) ? s.languages : (typeof (s && s.language) === 'string' && s.language ? [s.language] : []);
  o.sort = typeof o.sort === 'string' && SORTS[o.sort] !== undefined ? o.sort : '';
  o.languages = LANGS.filter((n) => lang.includes(n)); delete o.language;
  o.autoMature = o.autoMature === true;
  o.showLabeled = o.showLabeled === true;
  const h = {}; for (const k of Object.keys(HIDE)) h[k] = o.hide && o.hide[k] === true; o.hide = h;
  o.autoTheatre = o.autoTheatre === true;
  o.autoUnmute = o.autoUnmute === true;
  if (!QUALITIES[o.quality]) o.quality = 'auto';
  return o;
}
