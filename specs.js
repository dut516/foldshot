// Store specs, checked against the official pages on 2026-12-01:
// Apple: https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications
// Google Play: https://support.google.com/googleplay/android-developer/answer/9866151
export const SPECS_CHECKED = '2026-12-01';

export const TARGETS = [
  // Apple iPhone Duo (required from April 2027 for builds with the iOS 27.1 SDK or later)
  { id: 'apple-inner-portrait',  store: 'apple', group: 'iPhone Duo · inner display', label: 'Inner, portrait',  w: 2007, h: 2853 },
  { id: 'apple-inner-landscape', store: 'apple', group: 'iPhone Duo · inner display', label: 'Inner, landscape', w: 2853, h: 2007 },
  { id: 'apple-outer-portrait',  store: 'apple', group: 'iPhone Duo · outer display', label: 'Outer, portrait',  w: 1398, h: 2034 },
  { id: 'apple-outer-landscape', store: 'apple', group: 'iPhone Duo · outer display', label: 'Outer, landscape', w: 2034, h: 1398 },
  // Google Play foldables (3–8 screenshots, each side 960–3840 px, ≤ 8 MB, no stretching or black bars)
  { id: 'play-square',      store: 'play', group: 'Play foldable', label: '1:1 unfolded inner (required)',            w: 2160, h: 2160 },
  { id: 'play-wide',        store: 'play', group: 'Play foldable', label: '4:3 unfolded inner, landscape (apps: required)', w: 2560, h: 1920 },
  { id: 'play-outer-tall',  store: 'play', group: 'Play foldable', label: '10:16 folded outer, portrait (apps: required)', w: 1600, h: 2560 },
  { id: 'play-wide-portrait', store: 'play', group: 'Play foldable', label: '3:4 unfolded inner, portrait (games)',   w: 1920, h: 2560 },
  { id: 'play-outer-wide',  store: 'play', group: 'Play foldable', label: '16:10 folded outer, landscape (games)',     w: 2560, h: 1600 },
  // Standard store sizes (Pro): the rest of a full listing in the same run
  { id: 'apple-iphone-medium', store: 'apple', pro: true, group: 'Standard', label: 'iPhone 6.3" (required)',  w: 1206, h: 2622 },
  { id: 'apple-iphone-large',  store: 'apple', pro: true, group: 'Standard', label: 'iPhone 6.9"',             w: 1320, h: 2868 },
  { id: 'apple-ipad-13',       store: 'apple', pro: true, group: 'Standard', label: 'iPad 13" (if on iPad)',   w: 2064, h: 2752 },
  { id: 'play-phone',          store: 'play-std', pro: true, group: 'Standard', label: 'Phone 9:16 (2–8 required)', w: 1080, h: 1920 },
  { id: 'play-phone-landscape', store: 'play-std', pro: true, group: 'Standard', label: 'Phone 16:9 landscape (optional)', w: 1920, h: 1080 },
  { id: 'play-tablet',        store: 'play-std', pro: true, group: 'Standard', label: 'Tablet 16:9 landscape (4+ suggested, no caption)', w: 2560, h: 1440, noCaption: true },
];

export const FREE_MAX_SHOTS = 2;

export const PRESETS = {
  'both-apps':  ['apple-inner-portrait', 'apple-outer-portrait', 'play-square', 'play-wide', 'play-outer-tall'],
  'apple':      ['apple-inner-portrait', 'apple-outer-portrait'],
  'play-apps':  ['play-square', 'play-wide', 'play-outer-tall'],
  'play-games': ['play-square', 'play-wide', 'play-outer-wide'],
  'full-set':   ['apple-inner-portrait', 'apple-outer-portrait', 'play-square', 'play-wide', 'play-outer-tall',
                 'apple-iphone-medium', 'apple-iphone-large', 'apple-ipad-13', 'play-phone', 'play-tablet'],
};

export const RULES = {
  play: { min: 960, max: 3840, maxBytes: 8 * 1024 * 1024, minCount: 3, maxCount: 8 },
  apple: { maxPerSize: 10 },
};

/** Check one rendered image against its store's rules. Returns a list of problems (empty = OK). */
export function checkImage(target, width, height, bytes) {
  const problems = [];
  if (width !== target.w || height !== target.h) problems.push(`size is ${width}×${height}, expected ${target.w}×${target.h}`);
  if (target.store === 'play' || target.store === 'play-std') {
    const r = target.store === 'play' ? RULES.play : { min: 320, max: 7680, maxBytes: RULES.play.maxBytes };
    if (Math.min(width, height) < r.min || Math.max(width, height) > r.max) problems.push(`each side must be ${r.min}–${r.max} px`);
    if (bytes > r.maxBytes) problems.push('larger than 8 MB');
  }
  return problems;
}

/** Store-level checklist for the current set of outputs. */
export function checklist(outputs) {
  const by = (id) => outputs.filter((o) => o.target.id === id).length;
  const play = outputs.filter((o) => o.target.store === 'play').length;
  const items = [];
  const anyApple = outputs.some((o) => o.target.store === 'apple');
  if (anyApple) {
    items.push({ ok: by('apple-inner-portrait') + by('apple-inner-landscape') > 0, text: 'Apple: at least one iPhone Duo inner-display screenshot' });
    items.push({ ok: by('apple-outer-portrait') + by('apple-outer-landscape') > 0, text: 'Apple: at least one iPhone Duo outer-display screenshot' });
    items.push({ ok: true, text: 'Apple: JPEG output, no alpha channel' });
  }
  if (play > 0) {
    items.push({ ok: by('play-square') > 0, text: 'Play: at least one 1:1 inner-screen screenshot' });
    items.push({ ok: by('play-wide') + by('play-wide-portrait') > 0, text: 'Play: at least one 4:3 (or 3:4 for games) inner-screen screenshot' });
    items.push({ ok: by('play-outer-tall') + by('play-outer-wide') > 0, text: 'Play: at least one 10:16 (or 16:10 for games) outer-screen screenshot' });
    const okCount = play >= RULES.play.minCount && play <= RULES.play.maxCount;
    const hint = play > RULES.play.maxCount ? ' — remove a screenshot or untick a Play size' : play < RULES.play.minCount ? ' — add another screenshot or Play size' : '';
    items.push({ ok: okCount, text: `Play: 3–8 foldable screenshots in total (now ${play})${hint}` });
  }
  const phone = by('play-phone') + by('play-phone-landscape');
  if (phone) items.push({ ok: phone >= 2 && phone <= 8, text: `Play phone: 2–8 screenshots (now ${phone})` });
  const tab = by('play-tablet');
  if (tab) items.push({ ok: tab >= 4, text: `Play tablet: 4 or more recommended for large screens (now ${tab})` });
  if (outputs.some((o) => o.target.pro && o.target.store === 'apple')) {
    items.push({ ok: by('apple-iphone-medium') > 0, text: 'Apple: iPhone 6.3" (Dynamic Island, medium) is the required iPhone size' });
  }
  return items;
}
