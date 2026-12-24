// Best scores, stamps and settings. Storage may be missing in a sandboxed frame, so every access is guarded.
const KEY = 'lamplight-eve-v1';
const fresh = () => ({
  best: 0,
  bestHomes: 0,
  nights: 0,
  stamps: {},
  learned: false,
  story: false,
  settings: { music: 0.7, sound: 0.9, muted: false, quality: 'auto', calm: null, invert: false, assist: 1 },
});
export const save = fresh();
try {
  const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (raw) {
    Object.assign(save, raw, { settings: { ...save.settings, ...raw.settings }, stamps: raw.stamps || {} });
  }
} catch {
  /* play without saving */
}
if (save.settings.calm === null) {
  try {
    save.settings.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    save.settings.calm = false;
  }
}
export function store() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* play without saving */
  }
}
