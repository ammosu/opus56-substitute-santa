// Small maths kit: easing, seeded randomness, periodic and plain noise, polylines.
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent approach: covers 63% of the gap every `tau` seconds. */
export const damp = (from, to, tau, dt) => to + (from - to) * Math.exp(-dt / tau);
export const wrapAngle = (a) => {
  a = (a + Math.PI) % TAU;
  return (a < 0 ? a + TAU : a) - Math.PI;
};

export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  next.int = (n) => Math.floor(next() * n);
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.chance = (p) => next() < p;
  return next;
}

export function hash2(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Value noise. Pass a period to make it tile. */
export function noise2(x, y, period = 0) {
  const x0 = Math.floor(x),
    y0 = Math.floor(y),
    fx = x - x0,
    fy = y - y0;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10),
    v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const m = period ? (n) => ((n % period) + period) % period : (n) => n;
  const a = hash2(m(x0), m(y0)),
    b = hash2(m(x0 + 1), m(y0)),
    c = hash2(m(x0), m(y0 + 1)),
    d = hash2(m(x0 + 1), m(y0 + 1));
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, octaves = 4, period = 0) {
  let sum = 0,
    amp = 0.5,
    norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x, y, period);
    norm += amp;
    amp *= 0.5;
    x *= 2;
    y *= 2;
    period *= 2;
  }
  return sum / norm;
}
export function ridged(x, y, octaves = 5) {
  let sum = 0,
    amp = 0.5,
    prev = 1,
    norm = 0;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(noise2(x, y) * 2 - 1);
    n *= n;
    sum += n * amp * prev;
    norm += amp;
    prev = n;
    amp *= 0.5;
    const nx = x * 1.62 + y * 1.18 + 7.1;
    y = y * 1.62 - x * 1.18 + 3.7;
    x = nx;
  }
  return sum / norm;
}

/** Catmull-Rom curve through [x, z] points, resampled at even spacing. */
export function curve(points, step = 2, closed = false) {
  const n = points.length,
    dense = [];
  const at = (i) => (closed ? points[(i + n) % n] : points[clamp(i, 0, n - 1)]);
  const spans = closed ? n : n - 1;
  for (let i = 0; i < spans; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 24; k++) {
      const t = k / 24,
        t2 = t * t,
        t3 = t2 * t;
      dense.push(
        b.map(
          (_, j) =>
            0.5 *
            (2 * b[j] +
              (c[j] - a[j]) * t +
              (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 +
              (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3),
        ),
      );
    }
  }
  dense.push(closed ? dense[0] : points[n - 1]);
  let total = 0;
  const acc = [0];
  for (let i = 1; i < dense.length; i++)
    acc.push((total += Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1])));
  const count = Math.max(2, Math.round(total / step)),
    out = [];
  let j = 0;
  for (let i = 0; i <= count; i++) {
    const s = (total * i) / count;
    while (j < acc.length - 2 && acc[j + 1] < s) j++;
    const t = (s - acc[j]) / (acc[j + 1] - acc[j] || 1);
    out.push({ s, x: lerp(dense[j][0], dense[j + 1][0], t), z: lerp(dense[j][1], dense[j + 1][1], t) });
  }
  for (let i = 0; i < out.length; i++) {
    const a = out[Math.max(0, i - 1)],
      b = out[Math.min(out.length - 1, i + 1)],
      l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    out[i].tx = (b.x - a.x) / l;
    out[i].tz = (b.z - a.z) / l;
  }
  if (closed) {
    const a = out[out.length - 2],
      b = out[1],
      l = Math.hypot(b.x - a.x, b.z - a.z);
    out[0].tx = out.at(-1).tx = (b.x - a.x) / l;
    out[0].tz = out.at(-1).tz = (b.z - a.z) / l;
  }
  out.length_m = total;
  return out;
}
/** Point on a resampled curve at arc length s. */
export function along(line, s) {
  const n = line.length - 1,
    f = clamp(s / line.length_m, 0, 1) * n,
    i = Math.min(n - 1, Math.floor(f)),
    t = f - i,
    a = line[i],
    b = line[i + 1];
  const tx = lerp(a.tx, b.tx, t),
    tz = lerp(a.tz, b.tz, t),
    l = Math.hypot(tx, tz) || 1;
  return {
    s,
    x: lerp(a.x, b.x, t),
    z: lerp(a.z, b.z, t),
    y: a.y === undefined ? undefined : lerp(a.y, b.y, t),
    tx: tx / l,
    tz: tz / l,
  };
}
/** Nearest point on a curve: distance, arc length and side. */
export function nearest(line, x, z) {
  let best = 1e9,
    at = 0,
    side = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i],
      b = line[i + 1],
      dx = b.x - a.x,
      dz = b.z - a.z,
      l2 = dx * dx + dz * dz;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / l2),
      px = x - a.x - dx * t,
      pz = z - a.z - dz * t,
      d = px * px + pz * pz;
    if (d < best) {
      best = d;
      at = i + t;
      side = Math.sign(dx * pz - dz * px);
    }
  }
  return { d: Math.sqrt(best), i: at, s: (at / (line.length - 1)) * line.length_m, side };
}
