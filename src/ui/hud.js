// In-flight readouts. DOM writes happen only when a value changes.
import * as THREE from '../../vendor/three.module.min.js';
import { HALF, streets, lanes, river, rail, places } from '../world/plan.js';
import { inland } from '../world/terrain.js';
import { nearest, clamp, TAU } from '../util/math.js';

const $ = (id) => document.getElementById(id),
  v = new THREE.Vector3();
export class Hud {
  constructor() {
    this.root = $('hud');
    this.last = {};
    this.pops = [];
    this.banner = $('h-banner');
    this.tipNode = $('h-tip');
    this.map = $('h-map').getContext('2d');
    this.base = this.drawBase();
    this.frame = 0;
    this.popRoot = $('pops');
    for (let i = 0; i < 9; i++) {
      const p = document.createElement('p');
      p.hidden = true;
      const b = document.createElement('b'),
        s = document.createElement('span');
      p.append(b, s);
      this.popRoot.append(p);
      this.pops.push({ p, b, s, t: 0, pos: new THREE.Vector3() });
    }
  }
  set(id, val, prop = 'textContent') {
    if (this.last[id + prop] === val) return false;
    this.last[id + prop] = val;
    $(id)[prop] = val;
    return true;
  }
  drawBase() {
    const S = 720,
      c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d'),
      k = S / (HALF * 2);
    g.fillStyle = 'rgba(16,27,66,.80)';
    g.fillRect(0, 0, S, S);
    g.setTransform(k, 0, 0, k, S / 2, S / 2);
    g.fillStyle = 'rgba(70,120,190,.55)';
    g.beginPath();
    g.moveTo(-HALF, HALF);
    for (let x = -HALF; x <= HALF; x += 8) {
      let z = 80;
      while (z < HALF && inland(x, z) > 0) z += 3;
      g.lineTo(x, z);
    }
    g.lineTo(HALF, HALF);
    g.fill();
    g.lineCap = g.lineJoin = 'round';
    const line = (l, w, s) => {
      g.beginPath();
      l.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z)));
      g.lineWidth = w;
      g.strokeStyle = s;
      g.stroke();
    };
    line(river, 18, 'rgba(70,120,190,.6)');
    line(rail, 2.4, 'rgba(150,170,220,.5)');
    for (const s of [...streets, ...lanes]) line(s.line, s.half * 2 + 3, 'rgba(178,196,240,.42)');
    g.fillStyle = 'rgba(178,196,240,.42)';
    g.beginPath();
    g.arc(0, 0, 29, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(90,150,210,.7)';
    g.beginPath();
    g.arc(places.pond.x, places.pond.z, places.pond.r, 0, 7);
    g.fill();
    return c;
  }
  /** Paint every readout once, all but invisible: the browser is slow the first time, and that must not fall in the first seconds of flight. */
  rehearse() {
    const { root, banner, tipNode } = this,
      hidden = [root, ...root.querySelectorAll('[hidden]')].filter((e) => e.hidden),
      words = [
        [banner.children[0], '入夜'],
        [banner.children[1], '先把附近的人家點亮'],
        [tipNode, '移動滑鼠轉向'],
        [$('h-street'), '燈芯大街'],
        [$('h-power'), '三連發'],
        ...this.pops.slice(0, 3).map((p) => [p.b, '+100']),
      ];
    for (const e of hidden) e.hidden = false;
    for (const [e, s] of words) e.textContent = s;
    root.classList.add('rehearsal');
    return new Promise((done) => {
      let n = 0;
      const tick = () => {
        if (++n < 6) return requestAnimationFrame(tick);
        root.classList.remove('rehearsal');
        for (const [e] of words) e.textContent = '';
        for (const e of hidden) e.hidden = true;
        done();
      };
      requestAnimationFrame(tick);
    });
  }
  show(on) {
    this.root.hidden = !on;
    if (!on) return;
    $('h-street').classList.remove('on');
    this.last.st = null;
    for (const p of this.pops) {
      p.t = 0;
      p.p.hidden = true;
    }
  }
  announce(title, line, warm = false, ms = 3400) {
    const b = this.banner;
    b.children[0].textContent = title;
    b.children[1].textContent = line || '';
    b.classList.toggle('warm', warm);
    b.classList.add('on');
    clearTimeout(this.bt);
    this.bt = setTimeout(() => b.classList.remove('on'), ms);
  }
  tip(html, key) {
    if (this.tipKey === key) return;
    this.tipKey = key;
    if (html) {
      this.tipNode.innerHTML = html;
      this.tipNode.classList.add('on');
    } else this.tipNode.classList.remove('on');
  }
  pop(pos, big, small, cls = '') {
    const q = this.pops.reduce((a, b) => (b.t < a.t ? b : a));
    q.t = 1.5;
    q.pos.copy(pos);
    q.b.textContent = big;
    q.s.textContent = small || '';
    q.p.className = cls;
    q.p.hidden = false;
  }
  update(dt, S) {
    const { night: n, flight: f, camera } = S;
    this.frame++;
    if (this.set('h-lit', String(n.lit)) && n.lit) {
      const e = $('h-lit');
      e.classList.add('hit');
      setTimeout(() => e.classList.remove('hit'), 160);
    }
    this.shown =
      this.shown === undefined || n.score < this.shown
        ? n.score
        : Math.min(n.score, this.shown + Math.max(10, (n.score - this.shown) * dt * 7));
    this.set(
      'h-score',
      n.free
        ? '自由飛行'
        : Math.round(this.shown / 10) * 10 === 0
          ? '0'
          : (Math.round(this.shown / 10) * 10).toLocaleString('en-US'),
    );
    const m = n.minutes,
      hh = Math.floor(m / 60) % 24,
      mm = Math.floor(m % 60);
    $('h-clock').hidden = n.free;
    if (!n.free) {
      this.set('h-time', String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'));
      this.set('h-act', n.current.name);
      $('h-clock').classList.toggle('last', n.act >= 4);
      if (this.frame % 6 === 0) {
        $('h-hour').setAttribute('transform', `rotate(${((m / 720) * 360) % 360} 24 24)`);
        $('h-min').setAttribute('transform', `rotate(${(m % 60) * 6} 24 24)`);
        const a = clamp(n.progress, 0.001, 0.9999) * TAU,
          x = 24 + Math.sin(a) * 21,
          y = 24 - Math.cos(a) * 21;
        $('h-arc').setAttribute('d', `M24 3A21 21 0 ${a > Math.PI ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}`);
      }
    }
    const any = n.free || n.rushing;
    this.set('h-gifts', any ? '不限' : String(n.gifts));
    const sk = $('h-sack');
    sk.classList.toggle('low', !any && n.gifts < 6);
    sk.classList.toggle('empty', !any && n.gifts === 0);
    const d = Math.round(f.dust * 100);
    if (this.last.dust !== d) {
      this.last.dust = d;
      $('h-dust').style.transform = `scaleX(${d / 100})`;
    }
    $('h-dustbox').classList.toggle('burn', f.boosting);
    const c = $('h-combo');
    c.hidden = n.combo < 2;
    if (!c.hidden) {
      if (this.set('h-times', '×' + n.multiplier)) {
        const e = $('h-times');
        e.classList.remove('up');
        void e.offsetWidth;
        e.classList.add('up');
      }
      this.set('h-run', String(n.combo));
      $('h-combobar').style.transform = `scaleX(${clamp(n.comboT / n.patience)})`;
    } else this.last['h-timestextContent'] = '';
    const pw = $('h-power');
    pw.hidden = !n.power;
    if (n.power) this.set('h-power', `${n.power === 'triple' ? '三連發' : '大磁鐵'}　${Math.ceil(n.powerT)} 秒`);
    // Floating scores follow their chimney.
    const W = innerWidth,
      H = innerHeight;
    for (const q of this.pops) {
      if (q.t <= 0) continue;
      q.t -= dt;
      if (q.t <= 0) {
        q.p.hidden = true;
        continue;
      }
      v.copy(q.pos).project(camera);
      let x = (v.x * 0.5 + 0.5) * W,
        y = (-v.y * 0.5 + 0.5) * H;
      if (v.z > 1) {
        x = W / 2;
        y = H * 0.62;
      }
      x = clamp(x, W * 0.2, W * 0.8);
      y = clamp(y, H * 0.26, H * 0.7) - (1.5 - q.t) * 46;
      q.p.style.transform = `translate(-50%,-50%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      q.p.style.opacity = Math.min(1, q.t * 2.4).toFixed(2);
    }
    // Direction to the current wish or the great tree.
    const w = S.goal,
      e = $('h-wish');
    if (w) {
      v.copy(w.pos).project(camera);
      const behind = v.z > 1;
      let x = v.x,
        y = v.y;
      if (behind) {
        x = -x;
        y = -y;
      }
      const off = behind || Math.abs(x) > 0.86 || Math.abs(y) > 0.72;
      if (behind) y = Math.min(y, -0.2);
      const s = off ? Math.min(0.8 / Math.max(Math.abs(x), 1e-3), 0.5 / Math.max(Math.abs(y), 1e-3)) : 1;
      if (off) {
        x *= s;
        y *= s;
      }
      // On a touch screen the throw and boost buttons own the lower right corner.
      if (this.frame % 30 === 1 || this.thumbs === undefined) {
        const b = $('t-boost').getBoundingClientRect();
        this.thumbs = b.width ? { x: b.left - 66, y: b.top - 52 } : null;
      }
      e.hidden = false;
      if (this.last.goal !== w.text) {
        this.last.goal = w.text;
        e.lastElementChild.textContent = w.text;
        this.goalHalf = e.lastElementChild.offsetWidth / 2 + 8;
      }
      const sx = clamp((x * 0.5 + 0.5) * W, this.goalHalf, W - this.goalHalf),
        // Keep the pointer out from under the clock and any announcement.
        top = this.banner.classList.contains('on') ? this.banner.offsetTop + this.banner.offsetHeight + 26 : 96,
        low = this.thumbs && sx > this.thumbs.x ? this.thumbs.y : H,
        sy = Math.max(top, Math.min(low, (-y * 0.5 + 0.5) * H - (off ? 0 : 46)));
      e.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`;
      e.firstElementChild.style.transform = `rotate(${off ? Math.atan2(x * W, y * H) : Math.PI}rad)`;
    } else e.hidden = true;
    if (this.frame % 2 === 0) this.drawMap(S);
    // Name of the street below.
    if (this.frame % 20 === 0) {
      let best = null,
        bd = 30;
      for (const s of streets) {
        const q = nearest(s.line, f.pos.x, f.pos.z);
        if (q.d < bd) {
          bd = q.d;
          best = s;
        }
      }
      const node = $('h-street');
      if (best && f.pos.y < 75) {
        const s = n.streets[best.id],
          t = s.done ? '全亮了' : `${s.lit} / ${s.homes.length} 戶`;
        if (this.last.st !== best.id + t) {
          this.last.st = best.id + t;
          node.replaceChildren(
            document.createTextNode(best.name),
            Object.assign(document.createElement('b'), { textContent: t }),
          );
        }
        node.classList.add('on');
      } else node.classList.remove('on');
    }
  }
  drawMap(S) {
    const g = this.map,
      { night: n, flight: f } = S,
      R = 150,
      z = 0.92;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, 300, 300);
    g.save();
    g.beginPath();
    g.arc(R, R, R - 4, 0, 7);
    g.clip();
    g.translate(R, R);
    g.rotate(-f.yaw);
    g.scale(z, z);
    g.translate(-f.pos.x, -f.pos.z);
    g.drawImage(this.base, -HALF, -HALF, HALF * 2, HALF * 2);
    for (const h of n.homes) {
      g.beginPath();
      g.arc(h.x, h.z, h.lit ? 4.2 : 4.6, 0, 7);
      g.fillStyle = h.lit ? (h.encore ? '#ff7a4a' : '#ffb650') : '#dbe8ff';
      g.globalAlpha = h.lit ? 0.75 : 1;
      g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = '#ff8a3c';
    for (const l of S.lanterns)
      if (l.on) {
        g.beginPath();
        g.moveTo(l.pos.x, l.pos.z - 7);
        g.lineTo(l.pos.x + 6, l.pos.z);
        g.lineTo(l.pos.x, l.pos.z + 7);
        g.lineTo(l.pos.x - 6, l.pos.z);
        g.fill();
      }
    for (const c of S.train) {
      g.fillStyle = c.load && !c.full ? '#ff6a5a' : '#a7b6e4';
      g.fillRect(c.x - 3, c.z - 3, 6, 6);
    }
    if (n.wish) {
      const h = n.wish.home,
        r = 9 + ((S.time * 14) % 12);
      g.strokeStyle = '#ffd38a';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(h.x, h.z, r, 0, 7);
      g.stroke();
    }
    g.restore();
    g.setTransform(1, 0, 0, 1, R, R);
    g.beginPath();
    g.moveTo(0, -15);
    g.lineTo(10, 11);
    g.lineTo(0, 5);
    g.lineTo(-10, 11);
    g.closePath();
    g.fillStyle = '#e63d30';
    g.strokeStyle = '#fff';
    g.lineWidth = 2.5;
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(0, 0, R - 4, 0, 7);
    g.strokeStyle = 'rgba(200,216,255,.45)';
    g.lineWidth = 2.5;
    g.stroke();
    const a = -f.yaw - Math.PI / 2;
    g.fillStyle = '#e4edff';
    g.font = '22px "LXGW Lamplight",serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('北', Math.cos(a) * (R - 18), Math.sin(a) * (R - 18));
  }
}
