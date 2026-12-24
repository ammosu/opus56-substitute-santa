// Stamp album artwork: one small line drawing per achievement.
import { STAMPS } from '../game/night.js';
const ART = {
  all: [
    '#94331f',
    '<path d="M8 60V44l9-8 9 8v16M27 60V40l13-12 13 12v20M54 60V44l9-8 9 8v16"/><path d="M17 28v-6M40 20v-8M63 28v-6M29 22l-4-4M51 22l4-4"/>',
  ],
  ice: [
    '#28607c',
    '<ellipse cx="40" cy="44" rx="32" ry="14"/><path d="M16 42c14 8 30-8 46 2M24 50c10-4 20 4 32-4"/><path d="M30 24l10-14 10 14M34 24h12"/>',
  ],
  gold: [
    '#7a5a12',
    '<path d="M40 14c-13 0-19 9-19 20v12h38V34c0-11-6-20-19-20z"/><path d="M16 46h48M40 46v7"/><circle cx="40" cy="57" r="4"/><path d="M40 14V8"/>',
  ],
  first: [
    '#8a4a2a',
    '<path d="M22 58V32l18-14 18 14v26z"/><path d="M34 58V42h12v16"/><path d="M40 18v-8M31 12l-4-5M49 12l4-5"/>',
  ],
  street: [
    '#23457a',
    '<path d="M8 58V36l10-8 10 8v22M28 58V30l12-10 12 10v28M52 58V36l10-8 10 8v22"/><path d="M6 20c10 8 24 8 34 0s24-8 34 0"/>',
  ],
  belfry: [
    '#3c3a63',
    '<path d="M24 62V26h32v36M28 26L40 6l12 20"/><path d="M31 62V44a9 9 0 0 1 18 0v18"/><path d="M36 36h8l2 6H34z"/>',
  ],
  arch: [
    '#2f5a62',
    '<path d="M6 22h68v8H6zM12 30v30M68 30v30M12 60V52a14 14 0 0 1 28 0v8M40 60v-8a14 14 0 0 1 28 0v8"/>',
  ],
  train: [
    '#7a2f2a',
    '<path d="M10 48V28h22v20zM32 48V36h30v12zM54 36V24h6v12"/><circle cx="20" cy="54" r="5"/><circle cx="40" cy="54" r="5"/><circle cx="55" cy="54" r="5"/><path d="M57 18c4-6 10-4 12-8"/>',
  ],
  combo: [
    '#6a4a1e',
    '<path d="M40 12c-10 2-13 10-13 20 0 8-3 10-6 14h38c-3-4-6-6-6-14 0-10-3-18-13-20zM34 52a6 6 0 0 0 12 0"/><path d="M12 26l-5-3M14 38H7M68 26l5-3M66 38h7"/>',
  ],
  high: [
    '#31578c',
    '<path d="M14 24a9 9 0 0 1 16-6 12 12 0 0 1 22 2 8 8 0 0 1 2 16H20a7 7 0 0 1-6-12z"/><path d="M40 42v18M33 54l7 8 7-8"/>',
  ],
  storm: ['#3f4f74', '<path d="M8 24h38a8 8 0 1 0-8-8M8 36h54a8 8 0 1 1-8 8M8 48h28a7 7 0 1 1-7 7"/>'],
  aurora: [
    '#1f6654',
    '<path d="M8 50c8-10 14 6 22-4s12 8 20-2 14 4 22-6"/><path d="M14 46V22M24 48V14M34 46V20M44 48V12M54 44V20M64 42V26"/>',
  ],
  steady: [
    '#7a2540',
    '<circle cx="40" cy="36" r="24"/><circle cx="40" cy="36" r="14"/><circle cx="40" cy="36" r="4"/><path d="M40 6v10M40 56v10M10 36h10M60 36h10"/>',
  ],
  low: [
    '#2c5a40',
    '<path d="M6 64V26l9-10 9 10v38M56 64V26l9-10 9 10v38"/><path d="M24 26c8 9 24 9 32 0"/><path d="M40 32.500v5"/><path d="M28 50c1 5 4 7 9 7h12M31 50h15l3 7M27 62h26c3 0 4-2 4-4"/>',
  ],
  town: [
    '#8a5a18',
    '<path d="M40 6l3.500 9.500L53 16l-7.500 6 2.500 9-8-5-8 5 2.500-9L27 16l9.500-.5z"/><path d="M40 32L26 62h28zM32 50h16M29 56h22"/>',
  ],
};
export function stampNodes(owned, only) {
  return STAMPS.filter((s) => !only || only.includes(s.id)).map((s) => {
    const d = document.createElement('div'),
      got = !!owned[s.id],
      [ink, art] = ART[s.id];
    d.className = 'stamp' + (got ? ' got' : '');
    d.style.setProperty('--ink', ink);
    d.innerHTML = `<i><svg viewBox="0 0 80 72">${art}</svg></i><b>${s.name}</b><small>${s.hint}</small>`;
    return d;
  });
}
