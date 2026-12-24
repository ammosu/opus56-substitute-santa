// Title, pause, settings, album and results.
import { save, store } from '../storage.js';
import { rankFor, STAMPS, twistFor } from '../game/night.js';
import { stampNodes } from './stamps.js';

const $ = (id) => document.getElementById(id),
  ALL = ['title', 'pause', 'results', 'album', 'settings'];
export class Screens {
  constructor(game) {
    this.g = game;
    this.stack = null;
    this.now = null;
    const click = (id, fn) => {
      $(id).onclick = () => {
        game.audio.unlock();
        game.audio.sfx('ui');
        fn();
      };
    };
    click('m-play', () => game.play1st());
    click('m-story', () => game.tellStory(() => game.toTitle()));
    click('q-skip', () => game.prologue.finish());
    $('prologue').onclick = (e) => e.target.id !== 'q-skip' && game.prologue.next();
    click('m-free', () => game.begin(true));
    click('m-stamps', () => this.open('album'));
    click('m-settings', () => this.open('settings'));
    click('p-resume', () => game.togglePause());
    click('p-restart', () => {
      const free = game.night.free;
      game.audio.pause(false);
      game.begin(free, game.keepLit);
    });
    click('p-settings', () => this.open('settings'));
    click('p-home', () => {
      game.audio.pause(false);
      game.toTitle();
    });
    click('r-again', () => game.begin(false));
    click('r-free', () => game.begin(true, true));
    click('r-home', () => game.toTitle());
    this.fullscreen();
    for (const b of document.querySelectorAll('[data-back]'))
      b.onclick = () => {
        game.audio.sfx('ui');
        this.sub();
      };
    const S = save.settings,
      apply = () => {
        store();
        game.audio.apply();
      };
    $('s-music').value = S.music;
    $('s-sound').value = S.sound;
    $('s-calm').checked = S.calm;
    $('s-invert').checked = S.invert;
    $('s-music').oninput = (e) => {
      S.music = +e.target.value;
      S.muted = false;
      document.body.classList.remove('muted');
      apply();
    };
    $('s-sound').oninput = (e) => {
      S.sound = +e.target.value;
      S.muted = false;
      document.body.classList.remove('muted');
      apply();
    };
    $('s-sound').onchange = () => game.audio.sfx('deliver', { combo: 3 });
    $('s-calm').onchange = (e) => {
      S.calm = e.target.checked;
      store();
    };
    $('s-invert').onchange = (e) => {
      S.invert = e.target.checked;
      store();
    };
    this.choice(
      's-quality',
      [
        ['auto', '自動'],
        ['high', '高'],
        ['mid', '中'],
        ['low', '低'],
      ],
      () => S.quality,
      (v) => game.setQuality(v),
    );
    this.choice(
      's-assist',
      [
        [0, '寬鬆'],
        [1, '標準'],
        [2, '職人'],
      ],
      () => S.assist,
      (v) => {
        S.assist = v;
        store();
      },
    );
    this.toastNode = document.createElement('div');
    this.toastNode.id = 'toast';
    document.body.append(this.toastNode);
    this.queue = [];
  }
  /** Offered only where the page is allowed to do it; a refusal changes nothing. */
  fullscreen() {
    const buttons = document.querySelectorAll('.full'),
      label = () => buttons.forEach((b) => (b.textContent = document.fullscreenElement ? '離開全螢幕' : '全螢幕'));
    for (const b of buttons) {
      b.hidden = !document.fullscreenEnabled;
      b.onclick = async () => {
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        } catch {
          buttons.forEach((q) => (q.hidden = true));
        }
      };
    }
    document.addEventListener('fullscreenchange', label);
  }
  choice(id, list, get, set) {
    const box = document.createElement('div'),
      bs = list.map(([v, t]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = t;
        b.onclick = () => {
          set(v);
          mark();
        };
        box.append(b);
        return [b, v];
      }),
      mark = () => bs.forEach(([b, v]) => b.setAttribute('aria-pressed', String(get() === v)));
    box.className = 'opts';
    $(id).append(box);
    (this.refresh ??= []).push(mark);
    mark();
  }
  show(name) {
    for (const mark of this.refresh || []) mark();
    this.now = name;
    this.over = null;
    document.body.classList.remove('over');
    document.body.classList.toggle('paused', name === 'pause');
    if (name === 'results') {
      this.queue.length = 0;
      this.toastNode.classList.remove('on');
    }
    for (const n of ALL) $(n).hidden = n !== name;
    if (name === 'title') {
      const s = save;
      $('m-record').textContent = s.best
        ? `最佳 ${s.best.toLocaleString('en-US')} 分，最多點亮 ${s.bestHomes} 戶，郵票 ${Object.keys(s.stamps).length} / ${STAMPS.length}`
        : '';
      const tw = twistFor(s.nights);
      if (tw)
        $('m-record').append(
          Object.assign(document.createElement('strong'), { textContent: `今晚是${tw.name}：${tw.line}` }),
        );
    }
    if (name === 'pause') this.keys();
    if (name) this.focus($(name).querySelector('.go'));
  }
  /** Move focus only for people who are steering with keys or a pad. */
  focus(node) {
    if (['keys', 'pad'].includes(this.g.input?.mode)) node?.focus({ preventScroll: true });
    else document.activeElement?.blur?.();
  }
  open(name) {
    this.over = name;
    document.body.classList.add('over');
    $(name).hidden = false;
    if (name === 'album') {
      const n = Object.keys(save.stamps).length;
      $('a-lead').textContent = n
        ? `收到 ${n} 張，還有 ${STAMPS.length - n} 張等著寄出`
        : '還沒有郵票。照著下面的提示飛飛看';
      $('a-stamps').replaceChildren(...stampNodes(save.stamps));
    }
    this.focus($(name).querySelector('button'));
  }
  /** Close whatever is on top. Returns true if something was closed. */
  sub() {
    if (!this.over) return false;
    $(this.over).hidden = true;
    this.over = null;
    document.body.classList.remove('over');
    this.focus($(this.now)?.querySelector('.go'));
    return true;
  }
  confirm() {
    if (this.g.state === 'prologue') return void this.g.prologue.next();
    if (this.over) return void this.sub();
    if (this.now) $(this.now).querySelector('.go')?.click();
  }
  keys() {
    const touch = document.body.classList.contains('by-touch'),
      pad = this.g.input.mode === 'pad';
    const rows = touch
      ? [
          ['左半邊拖曳', '轉向、升降'],
          ['投禮物', '準星變金色時按'],
          ['衝刺', '按住加速，消耗星塵'],
        ]
      : pad
        ? [
            ['左搖桿', '轉向、升降'],
            ['A', '投禮物'],
            ['RB', '衝刺'],
            ['LT', '慢飛'],
            ['Start', '暫停'],
          ]
        : [
            ['滑鼠或 WASD', '轉向、升降'],
            ['左鍵或空白鍵', '投禮物'],
            ['右鍵或 Shift', '衝刺'],
            ['C', '慢飛，轉彎更小'],
            ['M / Esc', '靜音 / 暫停'],
          ];
    $('p-keys').replaceChildren(
      ...rows.flatMap(([a, b]) => [
        Object.assign(document.createElement('dt'), { textContent: a }),
        Object.assign(document.createElement('dd'), { textContent: b }),
      ]),
    );
    let sky = $('p-sky');
    if (!sky) {
      sky = document.createElement('div');
      sky.id = 'p-sky';
      sky.className = 'rows';
      sky.innerHTML =
        '<fieldset id="p-weather"><legend>天氣</legend></fieldset><fieldset id="p-evening"><legend>夜色</legend></fieldset>';
      $('p-keys').before(sky);
      this.choice(
        'p-weather',
        [
          ['dusk', '晴夜'],
          ['wish', '小雪'],
          ['storm', '暴風雪'],
          ['aurora', '極光'],
        ],
        () => this.g.weather.name,
        (v) => this.g.weather.go(v),
      );
      this.choice(
        'p-evening',
        [
          ['clear', '平常'],
          ['moon', '滿月'],
          ['lanterns', '天燈'],
          ['train', '大雪'],
          ['light', '星夜'],
          ['fog', '濃霧'],
        ],
        () => this.g.weather.evening,
        (v) => this.g.weather.tonight((this.g.freeSky = v)),
      );
    }
    sky.hidden = !this.g.night.free;
    const tw = this.g.night.twist;
    $('p-twist').hidden = !tw;
    if (tw) $('p-twist').textContent = `今晚是${tw.name}。${tw.line}`;
    $('p-restart').textContent = this.g.night.free ? '回到湖上重新起飛' : '重新開始這一晚';
  }
  light(t) {
    const s = $('title').querySelectorAll('h1 span');
    s.forEach((e, i) => e.classList.toggle('on', t > 0.7 + i * 0.42));
  }
  toast(s) {
    this.queue.push(s);
    if (this.queue.length === 1) this.nextToast();
  }
  nextToast() {
    const s = this.queue[0];
    if (!s || this.now === 'results') {
      this.queue.length = 0;
      return;
    }
    this.toastNode.replaceChildren(...stampNodes({ [s.id]: 1 }, [s.id]));
    const n = this.toastNode.querySelector('small');
    if (n) n.textContent = '收進集郵冊';
    this.toastNode.classList.add('on');
    setTimeout(() => {
      this.toastNode.classList.remove('on');
      setTimeout(() => {
        this.queue.shift();
        this.nextToast();
      }, 420);
    }, 2800);
  }
  results() {
    const g = this.g,
      n = g.night,
      rank = rankFor(n.score),
      acc = n.thrown ? Math.round((n.hits / n.thrown) * 100) : 0;
    this.show('results');
    $('r-head').textContent = `你點亮了 ${n.lit} 戶人家`;
    const S = $('r-score'),
      t0 = performance.now(),
      tick = () => {
        const k = Math.min(1, (performance.now() - t0) / 1300),
          e = 1 - (1 - k) ** 3;
        S.textContent =
          Math.round((n.score * e) / 10) * 10 === n.score
            ? n.score.toLocaleString('en-US')
            : (Math.round((n.score * e) / 10) * 10).toLocaleString('en-US');
        if (k < 1 && this.now === 'results') requestAnimationFrame(tick);
      };
    tick();
    $('r-rank').textContent = rank.name;
    const best = n.score > g.wasBest;
    $('r-next').textContent =
      (best && g.wasBest ? `比上次最佳多 ${(n.score - g.wasBest).toLocaleString('en-US')} 分。` : '') +
      (rank.next
        ? `再 ${(rank.next[0] - n.score).toLocaleString('en-US')} 分升上「${rank.next[1]}」`
        : '沒有更高的頭銜了');
    const rows = [
      ['點完的街道', `${n.streetsDone} / 8`],
      ['最長連擊', n.best],
      ['命中率', acc + '%'],
      ['正中煙囪', n.perfect],
      ['實現的願望', n.wishes],
      ['煙火', n.shows],
      ['星星獎勵', g.starBonus ? '+' + g.starBonus.toLocaleString('en-US') : '沒趕上'],
    ];
    $('r-list').replaceChildren(
      ...rows.flatMap(([a, b]) => [
        Object.assign(document.createElement('dt'), { textContent: a }),
        Object.assign(document.createElement('dd'), { textContent: b }),
      ]),
    );
    const soon = twistFor(save.nights);
    $('r-soon').textContent = soon ? `下一晚是${soon.name}：${soon.line}` : '';
    $('r-stamps').replaceChildren(...(g.newStamps.length ? stampNodes(save.stamps, g.newStamps) : []));
  }
}
