// Traditional tunes in the public domain, written as [note, beats]. Arrangements are generated in audio.js.
// Notes: letter + optional # or b + octave. 'r' rests.
const parse = (s) =>
  s
    .trim()
    .split(/\s+/)
    .filter((t) => t !== '|')
    .map((t) => {
      const [n, d] = t.split(':');
      return [n, Number(d || 1)];
    });
const chords = (s) =>
  s
    .trim()
    .split(/\s+/)
    .map((t) => {
      const [n, d] = t.split(':');
      return [n, Number(d || 0)];
    });
const song = (name, beats, bpm, key, melody, harmony, span) => ({
  name,
  beats,
  bpm,
  key,
  melody: parse(melody),
  chords: chords(harmony).map(([n, d]) => [n, d || span]),
});

export const SONGS = {
  // Franz Xaver Gruber, 1818
  silent: song(
    '平安夜',
    3,
    84,
    'C',
    `G4:1.5 A4:.5 G4 | E4:3 | G4:1.5 A4:.5 G4 | E4:3 | D5:2 D5 | B4:3 | C5:2 C5 | G4:3 | A4:2 A4 | C5:1.5 B4:.5 A4 | G4:1.5 A4:.5 G4 | E4:3 | A4:2 A4 | C5:1.5 B4:.5 A4 | G4:1.5 A4:.5 G4 | E4:3 | D5:2 D5 | F5:1.5 D5:.5 B4 | C5:3 | E5:3 | C5:1.5 G4:.5 E4 | G4:1.5 F4:.5 D4 | C4:3 | C4:3`,
    'C C C C G G C C F F C C F F C C G G7 C Am C G7 C C',
    3,
  ),
  // Welsh air "Nos Galan", 16th century
  deck: song(
    '裝飾廳堂',
    4,
    138,
    'F',
    `C5:1.5 Bb4:.5 A4 G4 | F4 G4 A4 F4 | G4:.5 A4:.5 Bb4:.5 G4:.5 A4:1.5 G4:.5 | F4 E4 F4:2 | C5:1.5 Bb4:.5 A4 G4 | F4 G4 A4 F4 | G4:.5 A4:.5 Bb4:.5 G4:.5 A4:1.5 G4:.5 | F4 E4 F4:2 | G4:1.5 A4:.5 Bb4 G4 | A4:1.5 Bb4:.5 C5 G4 | A4:.5 B4:.5 C5 D5:.5 E5:.5 F5 | E5 D5 C5:2 | C5:1.5 Bb4:.5 A4 G4 | F4 G4 A4 F4 | D5:.5 D5:.5 D5:.5 D5:.5 C5:1.5 Bb4:.5 | A4 G4 F4:2`,
    'F F F Dm C F C F F F F Dm C F C F C C F C F Dm C:1 G:1 C F F F Dm Bb F C F',
    2,
  ),
  // English traditional, 18th century or earlier
  merry: song(
    '願主賜你歡愉',
    4,
    122,
    'Em',
    `E4 | E4 B4 B4 A4 | G4 F#4 E4 D4 | E4 F#4 G4 A4 | B4:3 E4 | E4 B4 B4 A4 | G4 F#4 E4 D4 | E4 F#4 G4 A4 | B4:3 B4 | C5 A4 B4 C5 | D5 E5 B4 A4 | G4 E4 F#4 G4 | A4:2 G4 A4 | B4:2 C5 B4 | B4 A4 G4 F#4 | E4:2 G4:.5 F#4:.5 E4 | A4:2 G4 A4 | B4 C5 D5 E5 | B4 A4 G4 F#4 | E4:3`,
    'Em:1 Em:4 Em:2 D:2 C:2 Am:2 B:4 Em:4 Em:2 D:2 C:2 Am:2 B:4 Am:4 G:2 Bm:2 Em:4 D:4 G:4 G:2 B:2 Em:4 D:4 G:4 G:2 B:2 Em:3',
    4,
  ),
  // Mykola Leontovych, "Shchedryk", 1916: the four-note figure, over a falling bass with a new counter-line
  bells: song(
    '鐘聲',
    3,
    172,
    'Gm',
    `${'Bb4 A4:.5 Bb4:.5 G4 | '.repeat(4)} ${'Bb4 A4:.5 Bb4:.5 G4 | '.repeat(4)} D5 C5:.5 D5:.5 Bb4 | D5 C5:.5 D5:.5 Bb4 | D5 C5:.5 D5:.5 Bb4 | D5 C5:.5 D5:.5 Bb4 | G5 F5:.5 G5:.5 D5 | G5 F5:.5 G5:.5 D5 | Eb5 D5:.5 C5:.5 Bb4 | A4 Bb4:.5 C5:.5 D5 | ${'Bb4 A4:.5 Bb4:.5 G4 | '.repeat(4)} G4:.5 A4:.5 Bb4:.5 C5:.5 D5:.5 E5:.5 | F#5 G5:2 | D5 C5:.5 Bb4:.5 A4 | G4:3`,
    'Gm F Eb D Gm F Eb D Gm Bb Eb F Gm Gm Eb D Gm F Eb D Gm D Eb Gm',
    3,
  ),
  // French traditional, "Les anges dans nos campagnes"
  gloria: song(
    '天使歌唱',
    4,
    112,
    'F',
    `A4 A4 A4 C5 | C5:1.5 Bb4:.5 A4:2 | A4 G4 A4 C5 | A4:1.5 G4:.5 F4:2 | A4 A4 A4 C5 | C5:1.5 Bb4:.5 A4:2 | A4 G4 A4 C5 | A4:1.5 G4:.5 F4:2 | C5:2 D5:.5 C5:.5 Bb4:.5 A4:.5 | Bb4:2 C5:.5 Bb4:.5 A4:.5 G4:.5 | A4:2 Bb4:.5 A4:.5 G4:.5 F4:.5 | G4:1.5 C4:.5 C4:2 | F4 G4 A4 Bb4 | A4:2 G4:2 | C5:2 D5:.5 C5:.5 Bb4:.5 A4:.5 | Bb4:2 C5:.5 Bb4:.5 A4:.5 G4:.5 | A4:2 Bb4:.5 A4:.5 G4:.5 F4:.5 | G4:1.5 C4:.5 C4:2 | F4 G4 A4 Bb4 | A4:2 G4:2 | F4:4`,
    'F:4 C:2 F:2 F:4 C:2 F:2 F:4 C:2 F:2 F:4 C:2 F:2 F:2 D:2 Gm:2 C:2 F:2 Bb:2 C:4 F:2 Bb:2 F:2 C:2 F:2 D:2 Gm:2 C:2 F:2 Bb:2 C:4 F:2 Bb:2 F:2 C:2 F:4',
    4,
  ),
  // James Lord Pierpont, 1857
  jingle: song(
    '聖誕鈴聲',
    4,
    176,
    'G',
    `D4 B4 A4 G4 | D4:3 D4:.5 D4:.5 | D4 B4 A4 G4 | E4:4 | E4 C5 B4 A4 | F#4:4 | D5 D5 C5 A4 | B4:4 | D4 B4 A4 G4 | D4:4 | D4 B4 A4 G4 | E4:3 E4 | E4 C5 B4 A4 | D5 D5 D5 D5 | E5 D5 C5 A4 | G4:2 D5:2 | B4 B4 B4:2 | B4 B4 B4:2 | B4 D5 G4:1.5 A4:.5 | B4:4 | C5 C5 C5:1.5 C5:.5 | C5 B4 B4 B4:.5 B4:.5 | B4 A4 A4 B4 | A4:2 D5:2 | B4 B4 B4:2 | B4 B4 B4:2 | B4 D5 G4:1.5 A4:.5 | B4:4 | C5 C5 C5:1.5 C5:.5 | C5 B4 B4 B4:.5 B4:.5 | D5 D5 C5 A4 | G4:4`,
    'G G G C Am D D G G G G C Am D D G G G G G C G A D G G G G C G D G',
    4,
  ),
  // Lowell Mason, 1839
  joy: song(
    '普世歡騰',
    4,
    144,
    'D',
    `D5:2 C#5:1.5 B4:.5 | A4:3 G4 | F#4:2 E4:2 | D4:3 A4 | B4:3 B4 | C#5:3 C#5 | D5:3 D5 | D5 C#5 B4 A4 | A4:1.5 G4:.5 F#4 D5 | D5 C#5 B4 A4 | A4:1.5 G4:.5 F#4 F#4 | F#4 F#4 F#4 F#4:.5 G4:.5 | A4:3 G4:.5 F#4:.5 | E4 E4 E4 E4:.5 F#4:.5 | G4:3 F#4:.5 E4:.5 | D4 D5:2 B4 | A4:1.5 G4:.5 F#4 G4 | F#4:2 E4:2 | D4:4`,
    'D D D:2 A:2 D G A D D D D D D D A A D D D:2 A:2 D',
    4,
  ),
};
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = (n) => {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(n);
  return 12 * (Number(m[3]) + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
};
/** Chord name to pitch classes, root first. */
export function triad(name) {
  const m = /^([A-G])([#b]?)(m?)(7?)$/.exec(name),
    r = (SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  const t = [r, (r + (m[3] ? 3 : 4)) % 12, (r + 7) % 12];
  if (m[4]) t.push((r + 10) % 12);
  return t;
}
