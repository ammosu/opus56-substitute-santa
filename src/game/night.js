// One Christmas Eve: five hours of town time in five minutes, then the star.
import { clamp, lerp } from '../util/math.js';
import { streets } from '../world/plan.js';

export const ACTS = [
  { id: 'dusk', name: '入夜', from: 21 * 60, dur: 58, line: '先把附近的人家點亮' },
  { id: 'wish', name: '願望信', from: 22 * 60, dur: 62, line: '有人急著等禮物，跟著光柱飛過去' },
  { id: 'storm', name: '暴風雪', from: 22 * 60 + 40, dur: 60, line: '側風會吹偏禮物。你點亮的燈會替你指路' },
  { id: 'aurora', name: '極光', from: 23 * 60 + 10, dur: 62, line: '飛進綠色光帶，又快又加倍' },
  { id: 'rush', name: '午夜前', from: 23 * 60 + 40, dur: 58, line: '禮物不限量。亮著的煙囪再收一份，就放一發煙火' },
  { id: 'star', name: '最後一顆星', from: 23 * 60 + 58, dur: 40, line: '把星星放上大聖誕樹' },
];
/** From the second night on each evening has a character of its own, and its events come in a different order. */
export const TWISTS = [
  { id: 'lanterns', name: '天燈節', line: '天燈多一倍，每個包裹也多四份禮物' },
  { id: 'fog', name: '濃霧', line: '霧裡看不遠，每一戶的分數多五成' },
  { id: 'train', name: '加班列車', line: '貨車廂裝滿就換新的，一直收到午夜' },
  { id: 'moon', name: '滿月', line: '月色正好，正中煙囪的加分變三倍' },
  { id: 'light', name: '輕裝上路', line: '袋子只裝十二份，每一戶的分數加倍' },
];
export const twistFor = (nights) => (nights > 0 ? TWISTS[(nights - 1) % TWISTS.length] : null);
const ORDERS = [
    [1, 2, 3],
    [3, 1, 2],
    [2, 3, 1],
    [1, 3, 2],
    [2, 1, 3],
    [3, 2, 1],
  ],
  STARTS = [21 * 60, 22 * 60, 22 * 60 + 40, 23 * 60 + 10, 23 * 60 + 40, 23 * 60 + 58];
/** The running order of an evening. */
const planFor = (nights) => [0, ...ORDERS[nights % 6], 4, 5].map((k, i) => ({ ...ACTS[k], from: STARTS[i] }));

export const STAMPS = [
  { id: 'first', name: '第一盞燈', hint: '點亮任何一戶' },
  { id: 'street', name: '整條街都亮了', hint: '點完一整條街' },
  { id: 'belfry', name: '鐘聲底下', hint: '從鐘樓頂的拱門穿過去' },
  { id: 'arch', name: '橋下過', hint: '從任何一座橋拱底下飛過' },
  { id: 'train', name: '準時發車', hint: '一晚投滿列車的三節貨車廂' },
  { id: 'combo', name: '十五連響', hint: '連續投中 15 份' },
  { id: 'high', name: '雲端投遞', hint: '從煙囪上方 32 公尺以上投中' },
  { id: 'storm', name: '風雪夜歸人', hint: '在暴風雪裡點亮 12 戶' },
  { id: 'aurora', name: '追著極光跑', hint: '在光帶上投中 6 份' },
  { id: 'steady', name: '彈無虛發', hint: '一晚投 30 份以上，命中率 90%' },
  { id: 'low', name: '沿街低飛', hint: '在街道上飛得比屋簷低，撐 5 秒' },
  { id: 'town', name: '萬家燈火', hint: '一晚點亮 80 戶' },
  { id: 'all', name: '一戶不漏', hint: '一晚把全鎮每一戶都點亮' },
  { id: 'ice', name: '冰上留痕', hint: '貼著森林裡的冰池塘飛過去' },
  { id: 'gold', name: '金鈴在手', hint: '一晚拿到 65,000 分' },
];
/** The score that earns the golden bell, as a rank and as a stamp. */
export const GOLD = 65000;
export const RANKS = [
  [0, '見習代班'],
  [8000, '社區送報生'],
  [20000, '夜班郵差'],
  [40000, '銀鈴駕駛'],
  [GOLD, '金鈴駕駛'],
  [100000, '傳說中的那個人'],
];
export const rankFor = (s) => {
  let i = 0;
  while (i < RANKS.length - 1 && s >= RANKS[i + 1][0]) i++;
  return { name: RANKS[i][1], next: RANKS[i + 1], index: i };
};

export class Night {
  constructor(homes) {
    this.homes = homes;
    this.streets = Object.fromEntries(
      streets.map((s) => [
        s.id,
        { id: s.id, name: s.name, homes: homes.filter((h) => h.lot.street === s.id), done: false },
      ]),
    );
    this.free = false;
    this.start(false);
  }
  start(free, nights = 0) {
    this.plan = planFor(free ? 0 : nights);
    this.twist = free ? null : twistFor(nights);
    this.free = free;
    this.t = 0;
    this.act = -1;
    this.actT = 0;
    this.score = 0;
    this.combo = 0;
    this.comboT = 0;
    this.best = 0;
    this.lit = 0;
    this.thrown = 0;
    this.hits = 0;
    this.perfect = 0;
    this.cap = this.is('light') ? 12 : 30;
    this.gifts = this.is('light') ? 12 : 24;
    this.wish = null;
    this.wishWait = 6;
    this.wishes = 0;
    this.power = null;
    this.powerT = 0;
    this.trainHits = 0;
    this.streetsDone = 0;
    this.stormHits = 0;
    this.ribbonHits = 0;
    this.hold = true;
    this.over = false;
    this.starPlaced = false;
    this.powerNext = 0;
    this.skip = false;
    for (const h of this.homes) {
      h.lit = false;
      h.pending = 0;
      h.encore = false;
    }
    this.shows = 0;
    for (const s of Object.values(this.streets)) {
      s.done = false;
      s.lit = 0;
    }
    this.log = [];
  }
  is(id) {
    return this.twist?.id === id;
  }
  /** The last minute before midnight: presents are free and lit chimneys answer with fireworks. */
  get rushing() {
    return !this.free && this.act >= 0 && this.current.id === 'rush';
  }
  wants(h) {
    return !h.pending && (!h.lit || h.encore);
  }
  /** Long runs burn faster: ten seconds per hit at first, under six past forty. */
  get patience() {
    return lerp(10, 5.6, clamp(this.combo / 40));
  }
  get multiplier() {
    return Math.min(5, 1 + Math.floor(this.combo / 3));
  }
  get current() {
    return this.plan[Math.max(0, this.act)];
  }
  get minutes() {
    if (this.free) return 21 * 60 + this.t * 0.1;
    const a = this.current,
      next = this.plan[this.act + 1];
    return a.id === 'star'
      ? lerp(a.from, 24 * 60, clamp(this.actT / 30))
      : lerp(a.from, next.from, clamp(this.actT / a.dur));
  }
  get progress() {
    let done = 0,
      all = 0;
    this.plan.slice(0, 5).forEach((a, i) => {
      all += a.dur;
      if (i < this.act) done += a.dur;
      else if (i === this.act) done += Math.min(a.dur, this.actT);
    });
    return done / all;
  }
  get stormy() {
    return this.act >= 0 && this.current.id === 'storm';
  }
  update(dt, on) {
    if (this.over) return;
    if (this.act < 0) {
      this.act = 0;
      this.actT = 0;
      on.act(this.plan[0]);
    }
    if (!this.hold) {
      this.t += dt;
      if (!this.free) this.actT += dt;
    }
    if (this.combo > 0) {
      this.comboT -= dt * (this.hold ? 0 : 1);
      if (this.comboT <= 0) {
        on.comboEnd(this.combo);
        this.combo = 0;
      }
    }
    if (this.power) {
      this.powerT -= dt;
      if (this.powerT <= 0) {
        this.power = null;
        on.powerEnd();
      }
    }
    if (this.free) return;
    const a = this.current;
    if (this.skip) {
      this.skip = false;
      this.act = 4;
      this.actT = 0;
      on.act(this.current);
      return;
    }
    if (this.actT >= a.dur) {
      if (a.id === 'star') {
        this.finish(on);
        return;
      }
      this.act++;
      this.actT = 0;
      on.act(this.current);
    }
    if (['wish', 'aurora', 'rush'].includes(a.id) && !this.hold) {
      if (this.wish) {
        this.wish.left -= dt;
        if (this.wish.left <= 0) {
          on.wishLost(this.wish);
          this.wish = null;
          this.wishWait = 5;
        }
      } else if ((this.wishWait -= dt) < 0) on.wishNeeded();
    } else if (this.wish) {
      on.wishLost(this.wish);
      this.wish = null;
    }
  }
  finish(on) {
    if (this.over) return;
    this.over = true;
    on.over();
  }
  setWish(home) {
    this.wish = { home, left: 24, all: 24 };
  }
  /** Work out what a delivery is worth. Returns lines for the score popup. */
  deliver(g, ctx) {
    const h = g.home;
    this.hits++;
    this.combo++;
    this.comboT = this.patience;
    this.best = Math.max(this.best, this.combo);
    let pts = 100;
    const notes = [];
    const high = g.from - h.y;
    if (g.miss < ctx.perfect) {
      pts += this.is('moon') ? 300 : 100;
      this.perfect++;
      notes.push('正中煙囪');
    }
    if (high > 32) {
      pts += 80;
      notes.push('雲端投遞');
    }
    if (g.boost && !g.ribbon) {
      pts += 50;
      notes.push('疾速');
    }
    if (g.extra) notes.push('三連發');
    let times = this.multiplier;
    const a = this.act >= 0 ? this.current.id : 'dusk';
    if (!this.free) {
      if (a === 'storm') {
        times *= 1.5;
        this.stormHits++;
      }
      if (a === 'rush') times *= 2;
      if (this.is('fog')) times *= 1.5;
      if (this.is('light')) times *= 2;
    }
    if (g.ribbon) {
      times *= 2;
      this.ribbonHits++;
      notes.push('極光');
    }
    const wish = this.wish?.home === h;
    if (wish) {
      pts += 500;
      notes.unshift('願望實現');
      this.wishes++;
    }
    const fresh = !h.lit;
    h.lit = true;
    this.lit++;
    pts = Math.round((pts * times) / 10) * 10;
    this.score += pts;
    const s = this.streets[h.lot.street];
    let done = null;
    if (s && fresh) {
      s.lit++;
      if (s.lit === s.homes.length && !s.done) {
        s.done = true;
        this.streetsDone++;
        done = s;
        this.score += 1500;
      }
    }
    if (wish) {
      this.wish = null;
      this.wishWait = 7;
    }
    return { pts, notes, wish, done, high };
  }
  /** A second present for a house that is already lit. */
  encore(g, ctx) {
    g.home.encore = false;
    this.hits++;
    this.shows++;
    this.combo++;
    this.comboT = this.patience;
    this.best = Math.max(this.best, this.combo);
    const notes = ['煙火'];
    let pts = 100;
    if (g.miss < ctx.perfect) {
      pts += this.is('moon') ? 150 : 50;
      this.perfect++;
      notes.unshift('正中煙囪');
    }
    pts *= this.multiplier;
    if (!this.free) this.score += pts;
    return { pts, notes };
  }
  miss() {
    this.combo > 0 && (this.comboT -= 3.5);
  }
}
