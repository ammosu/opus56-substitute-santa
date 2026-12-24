// All sound is synthesised here: instruments, arrangements that follow the night, wind, and effects tuned to the current chord.
import { SONGS, midi, triad } from './songs.js';
import { clamp, damp } from '../util/math.js';

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const SCENES = {
  title: { song: 'silent', lead: 'box', pad: 0.5, comp: 'arp', level: 0.85, shift: 5 },
  dusk: { song: 'deck', lead: 'celesta', bass: 'pizz', comp: 'oom', bells: 0.5, level: 0.8 },
  wish: { song: 'merry', lead: 'flute', bass: 'pizz', comp: 'arp', bells: 0.35, pad: 0.25, level: 0.85 },
  storm: { song: 'bells', lead: 'celesta', bass: 'bow', comp: 'pulse', pad: 0.55, bells: 0.4, drum: 0.7, level: 0.95 },
  aurora: { song: 'gloria', lead: 'strings', bass: 'bow', comp: 'arp', pad: 0.6, bells: 0.45, level: 0.9 },
  rush: { song: 'jingle', lead: 'celesta', bass: 'pizz', comp: 'oom', bells: 1, drum: 0.5, pad: 0.2, level: 0.95 },
  star: { song: 'silent', lead: 'strings', bass: 'bow', comp: 'arp', pad: 0.6, level: 0.95, shift: 2 },
  finale: { song: 'joy', lead: 'brass', bass: 'bow', comp: 'pulse', pad: 0.7, bells: 0.8, drum: 0.8, level: 1 },
  free: {
    list: ['gloria', 'deck', 'silent', 'merry'],
    lead: 'celesta',
    bass: 'pizz',
    comp: 'arp',
    bells: 0.4,
    pad: 0.35,
    level: 0.8,
  },
};

export class Audio {
  constructor(settings) {
    this.s = settings;
    this.ctx = null;
    this.want = null;
    this.heat = 0;
  }
  unlock() {
    if (this.ctx) {
      if (this.ctx.state !== 'running' && !this.held) this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      this.setup(new C({ latencyHint: 'interactive' }));
      this.ctx.resume?.().catch(() => {});
      if (this.want) {
        const w = this.want;
        this.want = null;
        this.scene(w);
      }
    } catch {
      this.ctx = null;
    }
  }
  setup(ctx) {
    this.ctx = ctx;
    const g = (v) => {
      const n = ctx.createGain();
      n.gain.value = v;
      return n;
    };
    this.master = g(0);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -3;
    limit.ratio.value = 20;
    limit.attack.value = 0.001;
    limit.release.value = 0.08;
    this.master.connect(comp).connect(limit).connect(ctx.destination);
    this.music = g(0);
    this.duck = g(1);
    this.fx = g(0);
    this.air = g(1);
    this.music.connect(this.duck).connect(this.master);
    this.fx.connect(this.master);
    this.air.connect(this.fx);
    // A wide, snowy hall.
    const len = (2.9 * ctx.sampleRate) | 0,
      ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / ctx.sampleRate,
          k = clamp(0.55 - t * 0.16, 0.08, 1);
        lp += (Math.random() * 2 - 1 - lp) * k;
        d[i] = lp * Math.exp(-t * 2.3) * (t < 0.018 ? t / 0.018 : 1);
      }
    }
    const rev = ctx.createConvolver();
    rev.buffer = ir;
    this.wet = g(0.5);
    this.wetFx = g(0.42);
    this.wet.connect(rev);
    this.wetFx.connect(rev);
    const back = g(0.9);
    rev.connect(back).connect(this.master);
    const nb = (this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)),
      nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    // Sleigh bells: a cluster of inharmonic partials with a little rattle.
    const bl = (ctx.sampleRate * 0.28) | 0,
      jb = (this.jing = ctx.createBuffer(1, bl, ctx.sampleRate)),
      jd = jb.getChannelData(0),
      P = [...Array(14)].map((_, i) => [
        3900 + i * 431 + ((i * i * 37) % 210),
        Math.random() * 6,
        0.5 + Math.random() * 0.5,
      ]);
    for (let i = 0; i < bl; i++) {
      const t = i / ctx.sampleRate;
      let v = 0;
      for (const [f, p, a] of P) v += Math.sin(t * f * 6.2832 + p) * a;
      jd[i] = (v / 9 + (Math.random() * 2 - 1) * 0.22) * Math.exp(-t * 26) * (1 - Math.exp(-t * 900));
    }
    // Wind bed and boost rush.
    const loop = (type, f, q) => {
      const s = ctx.createBufferSource();
      s.buffer = nb;
      s.loop = true;
      const fl = ctx.createBiquadFilter();
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      const a = g(0);
      s.connect(fl).connect(a).connect(this.air);
      s.start();
      return { fl, a };
    };
    this.wind = loop('bandpass', 420, 0.7);
    this.howl = loop('bandpass', 760, 7);
    this.rush = loop('highpass', 2600, 0.4);
    this.apply();
  }
  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      S = this.s;
    this.master.gain.setTargetAtTime(S.muted || this.held ? 0 : 0.74, t, 0.06);
    const m = S.music * S.music * 3.0,
      f = S.sound * S.sound * 1.8;
    this.music.gain.setTargetAtTime(m, t, 0.05);
    this.wet.gain.setTargetAtTime(m * 0.5, t, 0.05);
    this.fx.gain.setTargetAtTime(f, t, 0.05);
    this.wetFx.gain.setTargetAtTime(f * 0.42, t, 0.05);
  }
  pause(on) {
    this.held = on;
    if (!this.ctx) return;
    this.apply();
    if (on) {
      clearTimeout(this.susp);
      this.susp = setTimeout(() => this.held && this.ctx.suspend().catch(() => {}), 350);
    } else {
      clearTimeout(this.susp);
      this.ctx.resume().catch(() => {});
    }
  }

  // ---- Instruments -------------------------------------------------------------------------
  env(peak, at, a, hold, r, out, wet = 0.4, pan = 0) {
    const c = this.ctx,
      g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(peak, at + a);
    if (hold > 0) g.gain.setValueAtTime(peak, at + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, at + a + hold + r);
    let n = g;
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      n = p;
    }
    n.connect(out);
    if (wet) {
      const w = c.createGain();
      w.gain.value = wet;
      n.connect(w);
      w.connect(out === this.music ? this.wet : this.wetFx);
    }
    return g;
  }
  osc(type, f, at, end, dest, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    o.detune.value = detune;
    o.connect(dest);
    o.start(at);
    o.stop(end);
    return o;
  }
  bell(m, at, vol, out = this.music, { decay = 1.3, bright = 1, pan = 0, wet = 0.5 } = {}) {
    const f = hz(m),
      g = this.env(vol, at, 0.003, 0, decay, out, wet, pan);
    this.osc('sine', f, at, at + decay, g);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.38 * bright, at);
    g2.gain.exponentialRampToValueAtTime(0.001, at + decay * 0.35);
    g2.connect(g);
    this.osc('sine', Math.min(16000, f * 4), at, at + decay * 0.4, g2);
    const g3 = this.ctx.createGain();
    g3.gain.setValueAtTime(0.16 * bright, at);
    g3.gain.exponentialRampToValueAtTime(0.001, at + 0.09);
    g3.connect(g);
    this.osc('sine', Math.min(15000, f * 9.2), at, at + 0.12, g3);
  }
  pluck(m, at, vol, out = this.music, { decay = 0.34, pan = 0, wet = 0.35 } = {}) {
    const f = hz(m),
      fl = this.ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = 1.2;
    fl.frequency.setValueAtTime(Math.min(9000, f * 9), at);
    fl.frequency.exponentialRampToValueAtTime(Math.max(120, f * 1.6), at + decay * 0.6);
    const g = this.env(vol, at, 0.004, 0, decay, out, wet, pan);
    fl.connect(g);
    this.osc('sawtooth', f, at, at + decay, fl);
    this.osc('triangle', f, at, at + decay, fl, 5);
  }
  bow(m, at, dur, vol, out = this.music, { cut = 5, attack = 0.09, pan = 0, wet = 0.6 } = {}) {
    const f = hz(m),
      fl = this.ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = 0.4;
    fl.frequency.setValueAtTime(f * 2.2, at);
    fl.frequency.linearRampToValueAtTime(Math.min(7000, f * cut), at + Math.min(0.35, dur * 0.6));
    const g = this.env(vol, at, Math.min(attack, dur * 0.5), Math.max(0, dur - attack), 0.32, out, wet, pan);
    fl.connect(g);
    const end = at + dur + 0.42;
    const a = this.osc('sawtooth', f, at, end, fl, -7),
      b = this.osc('sawtooth', f, at, end, fl, 7);
    const lfo = this.ctx.createOscillator(),
      lg = this.ctx.createGain();
    lfo.frequency.value = 5.2;
    lg.gain.setValueAtTime(0, at);
    lg.gain.linearRampToValueAtTime(f * 0.0042, at + 0.35);
    lfo.connect(lg);
    lg.connect(a.frequency);
    lg.connect(b.frequency);
    lfo.start(at);
    lfo.stop(end);
  }
  flute(m, at, dur, vol, out = this.music) {
    const f = hz(m),
      g = this.env(vol, at, 0.045, Math.max(0, dur - 0.08), 0.16, out, 0.6, 0.1),
      end = at + dur + 0.2,
      o = this.osc('triangle', f, at, end, g);
    const h = this.ctx.createGain();
    h.gain.value = 0.22;
    h.connect(g);
    this.osc('sine', f * 2, at, end, h);
    const lfo = this.ctx.createOscillator(),
      lg = this.ctx.createGain();
    lfo.frequency.value = 5.6;
    lg.gain.value = f * 0.005;
    lfo.connect(lg).connect(o.frequency);
    lfo.start(at + 0.12);
    lfo.stop(end);
    this.hiss(at, 0.07, vol * 0.25, f * 2.2, 2, out);
  }
  brass(m, at, dur, vol, out = this.music) {
    const f = hz(m),
      fl = this.ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = 0.8;
    fl.frequency.setValueAtTime(f * 1.4, at);
    fl.frequency.linearRampToValueAtTime(Math.min(6500, f * 6), at + 0.07);
    fl.frequency.linearRampToValueAtTime(f * 3.4, at + Math.max(0.1, dur));
    const g = this.env(vol, at, 0.03, Math.max(0, dur - 0.05), 0.2, out, 0.5);
    fl.connect(g);
    const end = at + dur + 0.25;
    this.osc('sawtooth', f, at, end, fl, -4);
    this.osc('sawtooth', f, at, end, fl, 5);
    this.osc('square', f / 2, at, end, fl);
  }
  hiss(at, dur, vol, f, q, out = this.fx, { type = 'bandpass', to = 0, wet = 0.2, pan = 0, attack = 0.004 } = {}) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const fl = this.ctx.createBiquadFilter();
    fl.type = type;
    fl.Q.value = q;
    fl.frequency.setValueAtTime(f, at);
    if (to) fl.frequency.exponentialRampToValueAtTime(to, at + dur);
    const g = this.env(vol * 2.6, at, attack, 0, dur, out, wet, pan);
    s.connect(fl).connect(g);
    s.start(at, Math.random() * 1.5, dur + 0.1);
  }
  thump(at, f0, f1, dur, vol, out = this.fx) {
    const g = this.env(vol * 1.3, at, 0.003, 0, dur, out, 0.12),
      o = this.osc('sine', f0, at, at + dur, g);
    o.frequency.exponentialRampToValueAtTime(f1, at + dur * 0.6);
  }
  jingle(at, vol, rate = 1, out = this.music) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.jing;
    s.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    s.connect(g).connect(out);
    s.start(at);
  }
  tower(m, at, vol, out = this.fx, decay = 4.2) {
    const f = hz(m);
    for (const [k, a, d] of [
      [0.5, 0.5, 1],
      [1, 1, 0.8],
      [1.19, 0.55, 0.6],
      [1.5, 0.35, 0.5],
      [2, 0.5, 0.45],
      [2.52, 0.28, 0.3],
      [3.01, 0.2, 0.22],
      [4.2, 0.13, 0.12],
    ]) {
      const g = this.env(vol * a, at, 0.004, 0, decay * d, out, 0.6);
      this.osc('sine', f * k, at, at + decay * d, g);
    }
    this.hiss(at, 0.05, vol * 0.5, 2400, 1, out);
  }

  // ---- Arranger ----------------------------------------------------------------------------
  scene(name) {
    this.want = name;
    if (!this.ctx || this.name === name) return;
    this.name = name;
    this.cfg = SCENES[name];
    this.pick = 0;
    this.startSong(this.ctx.currentTime + (name === 'finale' ? 1.1 : name === 'title' ? 0.7 : 0.5));
  }
  startSong(at) {
    const c = this.cfg,
      s = (this.song = SONGS[c.song || c.list[this.pick++ % c.list.length]]);
    this.t0 = at;
    this.beat = 60 / s.bpm;
    const shift = c.shift || 0;
    let b = 0;
    this.notes = s.melody.map(([n, d]) => {
      const e = { b, d, m: n === 'r' ? 0 : midi(n) + shift };
      b += d;
      return e;
    });
    this.total = b;
    b = 0;
    this.harm = s.chords.map(([n, d]) => {
      const e = { b, d, pc: triad(n).map((p) => (p + shift + 120) % 12) };
      b += d;
      return e;
    });
    this.ni = 0;
    this.bi = 0;
    this.verse = (this.verse || 0) + 1;
    this.pickup = s.name === '願主賜你歡愉' ? 1 : 0;
  }
  chordAt(b) {
    const h = this.harm;
    if (!h) return [0, 4, 7];
    for (let i = h.length - 1; i >= 0; i--) if (b >= h[i].b - 1e-6) return h[i].pc;
    return h[0].pc;
  }
  near(pc, low) {
    let m = low - (((low % 12) - pc + 12) % 12);
    while (m < low) m += 12;
    return m;
  }
  schedule(reach = 0.28) {
    const c = this.ctx,
      now = c.currentTime,
      ahead = now + reach,
      cfg = this.cfg,
      B = this.beat,
      lv = cfg.level,
      heat = this.heat;
    if (!this.song) return;
    if (this.t0 + this.total * B < now - 2) this.startSong(now + 0.1);
    while (this.ni < this.notes.length) {
      const n = this.notes[this.ni],
        at = this.t0 + n.b * B;
      if (at > ahead) break;
      this.ni++;
      if (!n.m || at < now - 0.05) continue;
      const d = n.d * B,
        acc = (n.b - this.pickup) % this.song.beats < 0.01 ? 1.12 : 1;
      this.lead(cfg.lead, n.m, at, d, lv * acc, n);
      if (heat > 0.35 && cfg.lead !== 'strings')
        this.bell(n.m + 12, at, 0.05 * heat * lv, this.music, { decay: 0.7, pan: 0.3 });
    }
    while (this.bi < this.total * 2) {
      const b = this.bi / 2,
        at = this.t0 + b * B;
      if (at > ahead) break;
      this.bi++;
      if (at < now - 0.05) continue;
      this.accompany(b, at, B, lv, heat);
    }
    if (this.ni >= this.notes.length && this.bi >= this.total * 2) {
      const end = this.t0 + this.total * B;
      this.startSong(end + (cfg.song === 'silent' ? B : 0));
    }
  }
  lead(kind, m, at, d, lv, n) {
    if (kind === 'box') {
      this.bell(m + 12, at, 0.15 * lv, this.music, { decay: 2.0, bright: 1.1, pan: -0.15 });
      if (this.verse % 2 === 0) this.bow(m, at, d, 0.03 * lv);
    } else if (kind === 'celesta') {
      this.bell(m + 12, at, 0.13 * lv, this.music, { decay: 1.1, pan: 0.12 });
      this.pluck(m, at, 0.05 * lv, this.music, { decay: 0.3, pan: -0.2 });
    } else if (kind === 'flute') this.flute(m + 12, at, d * 0.94, 0.085 * lv);
    else if (kind === 'strings') {
      this.bow(m, at, d, 0.05 * lv, this.music, { pan: -0.25 });
      this.bow(m + 12, at, d, 0.034 * lv, this.music, { pan: 0.25 });
      this.bell(m + 12, at, 0.05 * lv, this.music, { decay: 1.6 });
    } else if (kind === 'brass') {
      this.brass(m, at, d * 0.92, 0.055 * lv);
      this.bow(m + 12, at, d, 0.03 * lv);
      this.bell(m + 12, at, 0.07 * lv, this.music, { decay: 1.2 });
    }
  }
  accompany(b, at, B, lv, heat) {
    const cfg = this.cfg,
      beats = this.song.beats,
      pos = (((b - this.pickup) % beats) + beats) % beats,
      pc = this.chordAt(b),
      on = b % 1 === 0,
      change = this.harm.some((h) => Math.abs(h.b - b) < 1e-6),
      h = change && this.harm.find((q) => Math.abs(q.b - b) < 1e-6);
    const root = this.near(pc[0], 36),
      v = (i) => this.near(pc[i % pc.length], 55) + (i >= pc.length ? 12 : 0);
    if (cfg.pad && change)
      pc.forEach((p, i) =>
        this.bow(this.near(p, 52 + i * 3), at, h.d * B, 0.026 * cfg.pad * lv, this.music, {
          cut: 3,
          attack: 0.25,
          pan: (i - 1) * 0.4,
        }),
      );
    if (cfg.bass === 'pizz' && on && (pos === 0 || (beats === 4 && pos === 2)))
      this.pluck(pos === 0 ? root : this.near(pc[2], 36), at, 0.17 * lv, this.music, { decay: 0.42, wet: 0.15 });
    if (cfg.bass === 'bow' && change) {
      this.bow(root, at, h.d * B * 0.95, 0.085 * lv, this.music, { cut: 4, attack: 0.05, wet: 0.2 });
    }
    if (cfg.comp === 'oom' && on && pos % 2 === 1)
      for (let i = 0; i < 3; i++) this.pluck(v(i), at + i * 0.006, 0.05 * lv, this.music, { decay: 0.2, pan: 0.25 });
    if (cfg.comp === 'oom' && heat > 0.5 && !on)
      this.pluck(v(1 + (((b * 2) | 0) % 3)), at, 0.035 * lv * heat, this.music, { decay: 0.14, pan: -0.4 });
    if (cfg.comp === 'arp') {
      const k = [0, 2, 1, 2, 3, 2, 1, 2][(pos * 2) % 8];
      this.bell(v(k), at, 0.036 * lv * (on ? 1.1 : 0.8), this.music, {
        decay: 0.9,
        bright: 0.4,
        pan: (k - 1.5) * 0.25,
      });
    }
    if (cfg.comp === 'pulse') {
      this.pluck(v(((b * 2) | 0) % 3), at, 0.042 * lv, this.music, {
        decay: 0.16,
        pan: ((b * 2) | 0) % 2 ? 0.45 : -0.45,
      });
    }
    const bells = (cfg.bells || 0) * (0.65 + heat * 0.6);
    if (bells) this.jingle(at, 0.1 * bells * (on ? (pos === 0 ? 1 : 0.75) : 0.42), on ? 1 : 1.08);
    if (cfg.drum && pos === 0) this.thump(at, 88, 48, 0.42, 0.2 * cfg.drum * lv, this.music);
    if (cfg.drum && heat > 0.4 && beats === 4 && pos === 2)
      this.thump(at, 88, 50, 0.3, 0.11 * cfg.drum * lv, this.music);
  }

  // ---- Every frame -------------------------------------------------------------------------
  update(dt, g) {
    if (!this.ctx || this.held) return;
    const t = this.ctx.currentTime,
      f = g.flight,
      fly = g.state === 'fly',
      n = g.weather.now;
    this.heat = damp(this.heat, clamp((g.night.combo || 0) / 12) * (fly ? 1 : 0), 0.8, dt);
    this.schedule();
    const sp = fly ? clamp((f.speed - 10) / 40) : 0.12;
    this.wind.a.gain.setTargetAtTime(0.02 + sp * 0.1 + n.storm * 0.16, t, 0.15);
    this.wind.fl.frequency.setTargetAtTime(260 + sp * 620 + n.storm * 180 + Math.sin(g.time * 0.7) * 60, t, 0.2);
    this.howl.a.gain.setTargetAtTime(n.storm * (0.05 + 0.04 * Math.sin(g.time * 0.9)), t, 0.3);
    this.howl.fl.frequency.setTargetAtTime(620 + 230 * Math.sin(g.time * 0.43) + 90 * Math.sin(g.time * 1.7), t, 0.3);
    this.rush.a.gain.setTargetAtTime(fly ? (f.boosting ? 0.045 : 0) + (g.skimming || 0) * 0.035 : 0, t, 0.08);
    // Harness bells follow the gallop.
    if (fly) {
      this.gal = (this.gal || 0) + dt * (3.2 + f.speed * 0.075);
      if (this.gal > 1) {
        this.gal -= 1;
        this.alt = !this.alt;
        this.jingle(t + 0.01, (0.018 + sp * 0.02) * (this.alt ? 1 : 0.6), 0.84 + Math.random() * 0.08, this.fx);
      }
    }
  }
  /** Scale degrees that always agree with the chord being played. */
  tone(i) {
    const b = this.song ? Math.max(0, (this.ctx.currentTime - this.t0) / this.beat) : 0,
      pc = this.chordAt(b),
      k = pc.length;
    return this.near(pc[i % k], 72) + 12 * Math.floor(i / k);
  }
  sfx(name, o = {}) {
    const c = this.ctx;
    if (!c || this.held) return;
    const t = c.currentTime + 0.005,
      F = this.fx,
      x = o.x || 0,
      bell = (i, d, v, k = {}) => this.bell(this.tone(i), t + d, v, F, { pan: x, ...k });
    switch (name) {
      case 'deliver': {
        const k = Math.min(6, Math.floor((o.combo - 1) / 2));
        bell(k, 0, 0.21);
        bell(k + 1, 0.07, 0.19);
        bell(k + 2, 0.14, 0.21, { decay: 1.7 });
        if (o.perfect) {
          bell(k + 4, 0.21, 0.13, { decay: 2 });
          this.jingle(t + 0.14, 0.12, 1.2, F);
        }
        this.thump(t, 190, 70, 0.22, 0.34);
        this.hiss(t + 0.02, 0.5, 0.12, 500, 0.7, F, { to: 2600, attack: 0.08, pan: x });
        if (o.wish) for (let i = 0; i < 8; i++) bell(i, 0.2 + i * 0.055, 0.11, { decay: 1.6 });
        this.dip(0.7, 0.25);
        break;
      }
      case 'stitch':
        // The thread on the results screen: a soft note for each house, never faster than the ear can follow.
        if (t - (this.stitchT || 0) < 0.085) break;
        this.stitchT = t;
        bell(o.i % 7, 0, 0.05, { decay: 0.9, bright: 0.3 });
        break;
      case 'lock':
        bell(3, 0, 0.16, { decay: 0.24, bright: 0.3, wet: 0.1 });
        break;
      case 'sweet':
        bell(5, 0, 0.13, { decay: 0.3, bright: 0.5, wet: 0.15 });
        break;
      case 'throw':
        this.hiss(t, 0.3, 0.62, 1700, 0.9, F, { to: 420, attack: 0.03 });
        this.thump(t, 260, 130, 0.12, 0.26);
        break;
      case 'miss':
        this.hiss(t, 0.34, 0.42, 900, 0.5, F, { to: 240, type: 'lowpass', pan: x });
        this.thump(t, 120, 55, 0.2, 0.42);
        break;
      case 'splash':
        this.hiss(t, 0.55, 0.42, 1400, 0.6, F, { to: 500, pan: x });
        this.thump(t, 220, 90, 0.2, 0.28);
        break;
      case 'bump':
        this.thump(t, 130, 52, 0.28, 0.62);
        this.hiss(t, 0.25, 0.32, 700, 0.6, F, { to: 260 });
        this.jingle(t, 0.2, 0.8, F);
        break;
      case 'crash':
        this.thump(t, 150, 38, 0.5, 0.65);
        this.hiss(t, 0.6, 0.36, 1200, 0.4, F, { to: 180 });
        for (let i = 0; i < 5; i++) this.jingle(t + i * 0.06, 0.24, 0.7 + i * 0.07, F);
        this.dip(0.45, 0.9);
        break;
      case 'brush':
        this.hiss(t, 0.42, 0.26, 3400, 0.6, F, { to: 1500, attack: 0.03 });
        break;
      case 'lantern':
        this.hiss(t, 0.16, 0.12, 2400, 1.4);
        [0, 2, 3, 5].forEach((k, i) => this.pluck(this.tone(k) - 12, t + i * 0.06, 0.16, F, { decay: 0.5 }));
        bell(5, 0.24, 0.12);
        break;
      case 'empty':
        this.thump(t, 170, 120, 0.09, 0.26);
        this.thump(t + 0.1, 150, 100, 0.09, 0.2);
        break;
      case 'wish':
        bell(4, 0, 0.17, { decay: 1.8 });
        bell(3, 0.16, 0.15, { decay: 1.8 });
        bell(5, 0.32, 0.17, { decay: 2.2 });
        break;
      case 'wishLost':
        bell(2, 0, 0.09);
        bell(1, 0.18, 0.08);
        break;
      case 'comboEnd':
        bell(1, 0, 0.07);
        bell(0, 0.13, 0.07);
        break;
      case 'street':
        for (let i = 0; i < 13; i++)
          this.pluck(this.tone(i) - 12, t + i * 0.045, 0.12, F, { decay: 0.8, pan: i / 12 - 0.5, wet: 0.6 });
        this.tower(this.tone(0) - 12, t + 0.55, 0.16, F, 3);
        bell(9, 0.6, 0.12, { decay: 2.4 });
        this.dip(0.5, 0.8);
        break;
      case 'train':
        for (const [m, d] of [
          [69, 0],
          [72, 0],
          [76, 0],
        ]) {
          const g = this.env(0.055, t + d, 0.05, 0.34, 0.2, F, 0.7),
            o1 = this.osc('sawtooth', hz(m), t, t + 0.7, g);
          o1.frequency.setValueAtTime(hz(m) * 0.97, t);
          o1.frequency.linearRampToValueAtTime(hz(m), t + 0.08);
        }
        this.hiss(t, 0.5, 0.12, 2600, 0.5);
        for (let i = 0; i < 5; i++) bell(i + 2, 0.4 + i * 0.07, 0.13);
        break;
      case 'whistle':
        // Two breaths on a three-note steam chime.
        for (const [d, len] of [
          [0, 0.34],
          [0.5, 1.1],
        ])
          for (const m of [67, 71, 74]) {
            const g = this.env(0.055 * o.near, t + d, 0.07, len, 0.35, F, 0.9, x),
              w = this.osc('triangle', hz(m) * 0.96, t + d, t + d + len + 0.6, g);
            w.frequency.linearRampToValueAtTime(hz(m), t + d + 0.12);
            w.frequency.setValueAtTime(hz(m), t + d + len);
            w.frequency.linearRampToValueAtTime(hz(m) * 0.95, t + d + len + 0.4);
          }
        this.hiss(t, 0.4, 0.05 * o.near, 1900, 0.8, F, { pan: x });
        this.hiss(t + 0.5, 1.2, 0.05 * o.near, 1900, 0.8, F, { pan: x });
        break;
      case 'ribbon':
        for (let i = 0; i < 7; i++) bell(i + 1, i * 0.05, 0.07, { decay: 1.8, bright: 0.6 });
        this.hiss(t, 1, 0.1, 700, 1, F, { to: 5200, attack: 0.3 });
        break;
      case 'trick':
        for (let i = 0; i < 5; i++) this.pluck(this.tone(i), t + i * 0.05, 0.13, F, { decay: 0.4 });
        bell(6, 0.27, 0.14);
        break;
      case 'bell':
        this.tower(57, t, 0.22, F, 5);
        break;
      case 'act':
        if (o.id !== 'dusk') this.tower(this.tone(0) - 24, t, 0.2, F, 4.5);
        break;
      case 'stamp':
        this.thump(t, 120, 60, 0.16, 0.4);
        this.hiss(t, 0.08, 0.2, 900, 0.8);
        bell(4, 0.2, 0.1, { decay: 1.6 });
        bell(6, 0.3, 0.1, { decay: 1.8 });
        break;
      case 'ui':
        this.bell(79, t, 0.3, F, { decay: 0.25, wet: 0.15 });
        break;
      case 'crack':
        for (const d of [0, 0.045, 0.1]) {
          this.hiss(t + d, 0.035, 0.5 - d * 3, 2300 - d * 6000, 2.2, F, { wet: 0.12 });
          this.thump(t + d, 420, 130, 0.05, 0.34, F);
        }
        this.dip(0.02, 1.5);
        break;
      case 'switch':
        this.thump(t, 210, 48, 0.24, 0.7, F);
        this.hiss(t, 0.06, 0.4, 1500, 1, F);
        this.hiss(t + 0.07, 0.35, 0.16, 4200, 0.8, F, { to: 900 });
        this.dip(0.1, 1.2);
        break;
      case 'blackout': {
        const n = Math.round(6 + o.len * 3);
        for (let i = 0; i < n; i++) {
          const d = o.len * (0.12 + (0.55 * i) / n);
          this.thump(t + d, 120 - i * 2, 46, 0.2, 0.2 + (0.2 * i) / n);
          this.hiss(t + d, 0.09, 0.09, 1600, 1.2, F);
        }
        const g = this.env(0.12, t, 0.1, o.len * 0.4, o.len * 0.35, F, 0.4),
          a = this.osc('sawtooth', 96, t, t + o.len, g);
        a.frequency.exponentialRampToValueAtTime(24, t + o.len * 0.8);
        this.duck.gain.setTargetAtTime(0.25, t, 0.1);
        this.duck.gain.setTargetAtTime(1, t + o.len * 0.85, 0.3);
        break;
      }
      case 'starThrow':
        this.hiss(t, 0.9, 0.18, 500, 0.8, F, { to: 4800, attack: 0.3 });
        for (let i = 0; i < 10; i++) bell(i, i * 0.06, 0.08, { decay: 1.4 });
        break;
      case 'midnight':
        for (let i = 0; i < 8; i++) this.tower(50, t + i * 1.7, 0.2 * (i ? 0.8 : 1), F, 5);
        this.thump(t, 90, 34, 1, 0.5);
        this.hiss(t, 2.4, 0.2, 400, 0.5, F, { to: 6000, attack: 0.5 });
        for (let i = 0; i < 16; i++)
          this.bell(62 + [0, 4, 7, 12][i % 4] + 12 * Math.floor(i / 8), t + 0.15 + i * 0.06, 0.1, F, { decay: 2 });
        break;
      case 'burst': {
        const d = 0.12 + Math.random() * 0.1,
          v = t - (this.burstT ?? -9) < 0.6 ? 0.55 : 1; // a volley is many small reports, not one roar
        this.burstT = t;
        this.thump(t + d, 95, 36, 0.6, 0.26 * v);
        this.hiss(t + d, 0.9, 0.1 * v, 1800, 0.4, F, { to: 500, pan: x, wet: 0.6 });
        for (let i = 0; i < 9; i++)
          this.hiss(t + d + 0.3 + Math.random() * 0.8, 0.03, 0.05 * v, 5200, 2, F, { pan: x });
        break;
      }
    }
  }
  dip(to, time) {
    const g = this.duck.gain,
      t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(to, t, 0.02);
    g.setTargetAtTime(1, t + 0.08, time * 0.5);
  }
}
