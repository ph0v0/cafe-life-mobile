// 1:1 port of LOVE BLASTER (arcade_sim.luau + arcade_talk.luau + Canvas 2D sprite renderer)
import { ARCADE_TERRAIN, ARCADE_STAGES, ARCADE_SHEET, ARCADE_LINES } from '../arcade_data.js';
import { clamp } from './i18n_strings.js';

const W = 480;
const H = 216;
const T = {
  scroll: 0.6,
  ship_speed: [1.5, 1.9, 2.3, 2.7, 3.1],
  lives: 3,
  credits: 2,
  shot_cool: 6,
  shot_speed: 8,
  laser_speed: 9,
  laser_len: 64,
  max_level: 10,
  max_speed: 4,
  max_shots: 180,
  respawn: 70,
  invulnerable: 140,
  extend_first: 20000,
  extend_every: 60000,
  warning: 120,
  clear: 180,
  intro: 90,
  love_full: 100,
  beam_time: 180,
};

const PAT = [
  null,
  { spread: [0] },
  { spread: [0], twin: true },
  { spread: [-7, 0, 7] },
  { spread: [-7, 0, 7], bits: 1 },
  { spread: [-14, -7, 0, 7, 14], bits: 1 },
  { spread: [-14, -7, 0, 7, 14], bits: 2, bombs: 1 },
  { spread: [-14, -7, 0, 7, 14], bits: 2, bombs: 2, rear: true },
  { spread: [-21, -14, -7, 0, 7, 14, 21], bits: 3, bombs: 2, rear: true, bit_spread: true },
  { spread: [-21, -14, -7, 0, 7, 14, 21], bits: 4, bombs: 2, rear: true, beam: true, bit_spread: true },
  { spread: [-28, -21, -14, -7, 0, 7, 14, 21, 28], bits: 4, bombs: 2, rear: true, beam: true, bit_spread: true, hearts: true },
];
const NEED = [0, 1, 1, 1, 2, 2, 2, 2, 3, 3];

const GAIN = {
  twin: { hearts: 1, love: 8 },
  yield: { hearts: 2, love: 8 },
  save: { hearts: 1, love: 5 },
  boss_part: { hearts: 1, love: 6 },
  boss_down: { hearts: 3, love: 10 },
  stage_clear: { hearts: 2, love: 0 },
  both_alive: { hearts: 1, love: 0 },
  give_her: { hearts: 3, love: 10 },
  give_him: { hearts: 4, love: 12 },
  love_fire: { hearts: 2, love: 0 },
  together: { hearts: 1, love: 0 },
  secret: { hearts: 2, love: 20 },
  kill: { hearts: 0, love: 0.7 },
  graze: { hearts: 0, love: 1.2 },
};

function terrH(arr, cols, wx) {
  if (!arr || arr.length === 0) return 0;
  if (wx <= 0) return arr[0] || 0;
  const c = Math.floor(wx / 8);
  if (c >= cols) return arr[cols] || 0;
  const t = (wx - c * 8) / 8;
  return (arr[c] || 0) * (1 - t) + (arr[c + 1] || 0) * t;
}

export class ArcadeGame {
  constructor({ canvas, lang = 'zh', partnerName = 'Hina', callYou = '你', audio = null, onComment = null, onFinish = null }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.lang = lang;
    this.partnerName = partnerName;
    this.callYou = callYou;
    this.audio = audio;
    this.onComment = onComment;
    this.onFinish = onFinish;

    this.sheets = [];
    this.sheetsLoaded = false;
    this._loadSheets();

    this.autoMode = false;
    this.paused = false;
    this.running = false;
    this.rafId = 0;
    this.lastTs = 0;
    this.acc = 0;
    this.input = { up: false, down: false, left: false, right: false, shot: true, love: false, power: false };
    this.touchTarget = null;

    const linesMap = (ARCADE_LINES[lang === 'ja' ? 'ja' : 'zh'] || ARCADE_LINES.zh || {}).hina || {};
    this.lines = linesMap;
    this.talkCool = {};
    this.currentLine = '';

    this.reset(1);
  }

  _loadSheets() {
    const pages = (ARCADE_SHEET && ARCADE_SHEET.pages) || [
      'assets/arcade/sheet_0.png',
      'assets/arcade/sheet_1.png',
      'assets/arcade/sheet_2.png',
    ];
    let loaded = 0;
    this.sheets = pages.map((src) => {
      const img = new Image();
      img.onload = () => {
        loaded += 1;
        if (loaded === pages.length) this.sheetsLoaded = true;
      };
      img.src = './' + src.replace(/^\/+/, '');
      return img;
    });
  }

  say(key) {
    const now = performance.now() / 1000;
    if ((this.talkCool[key] || 0) > now) return;
    const list = this.lines[key];
    if (!list || list.length === 0) return;
    const row = list[Math.floor(Math.random() * list.length)];
    const txt = String(row.t || '').split('{YOU}').join(this.callYou);
    this.talkCool[key] = now + 2.5;
    this.currentLine = txt;
    if (this.onComment) this.onComment(txt, row.f || 'smile');
  }

  sfx(name, vol = 0.32) {
    if (this.audio) this.audio.playPath(`assets/audio/arcade/sfx_${name}.wav`, vol);
  }

  reset(stage = 1) {
    this.S = {
      frame: 0,
      stage,
      start_stage: stage,
      state: 'intro',
      state_t: 0,
      scroll: 0,
      speed: T.scroll,
      script_i: 0,
      players: [this._newPlayer(1), this._newPlayer(2)],
      enemies: [],
      shots: [],
      ebullets: [],
      items: [],
      fx: [],
      love: 0,
      love_ready: false,
      beam: null,
      hearts: 0,
      heart_log: {},
      warning: 0,
      boss: null,
      credits: T.credits,
      continues: 0,
      together_t: 0,
      ask: null,
      secret_used: false,
      stats: {
        kills: [0, 0],
        stage_reached: stage,
        cleared: 0,
        bosses: 0,
        deaths: [0, 0],
        twin: 0,
        yields: 0,
        saves: 0,
        gives: 0,
        beams: 0,
        clear_all: false,
      },
    };
    this.loadStage(stage);
    this.say('start');
  }

  _newPlayer(n) {
    return {
      n,
      alive: true,
      out: false,
      x: -20 - (n - 1) * 12,
      y: n === 1 ? 84 : 132,
      lives: T.lives,
      score: 0,
      level: 1,
      chips: 0,
      spd: 1,
      barrier: 0,
      inv: T.invulnerable,
      respawn: 0,
      cool: 0,
      entering: 45,
      trail: [],
      ai_wait: 0,
      ai_dir: [0, 0],
    };
  }

  floorY(x) {
    return H - terrH(this.S.tf, this.S.tcols, this.S.scroll + x);
  }
  ceilY(x) {
    return terrH(this.S.tc, this.S.tcols, this.S.scroll + x);
  }
  inTerrain(x, y) {
    return y >= this.floorY(x) || y <= this.ceilY(x);
  }

  loadStage(n) {
    const S = this.S;
    S.stage = n;
    S.scroll = 0;
    S.speed = T.scroll;
    S.script_i = 0;
    S.enemies = [];
    S.shots = [];
    S.ebullets = [];
    S.items = [];
    S.boss = null;
    S.warning = 0;
    S.beam = null;
    const t = ARCADE_TERRAIN[String(n)] || ARCADE_TERRAIN[n] || { cols: 720, floor: [], ceil: [] };
    S.tf = t.floor;
    S.tc = t.ceil;
    S.tcols = t.cols || 720;
    const stg = ARCADE_STAGES[String(n)] || ARCADE_STAGES[n] || { name: 'STAGE ' + n, events: [] };
    S.stageName = stg.name;
    S.script = [...(stg.events || [])].sort((a, b) => a.at - b.at);
    S.state = 'intro';
    S.state_t = 0;
    S.stats.stage_reached = Math.max(S.stats.stage_reached, n);
    for (const p of S.players) {
      if (!p.out) {
        p.alive = true;
        p.x = -20 - (p.n - 1) * 12;
        p.y = p.n === 1 ? 84 : 132;
        p.entering = 45;
        p.inv = T.invulnerable;
      }
    }
    if (this.audio) this.audio.playBgm(`assets/audio/arcade/bgm_stage${clamp(n, 1, 3)}.flac`, 0.18);
    this.say('stage' + n);
  }

  addHeart(reason) {
    const S = this.S;
    const g = GAIN[reason];
    if (!g) return;
    if (g.hearts > 0) {
      S.hearts += g.hearts;
      S.heart_log[reason] = (S.heart_log[reason] || 0) + g.hearts;
      this.sfx('heart', 0.28);
    }
    if (g.love > 0 && !S.beam) {
      const before = S.love;
      S.love = Math.min(T.love_full, S.love + g.love);
      if (before < T.love_full && S.love >= T.love_full) {
        S.love_ready = true;
        this.sfx('love_ready', 0.35);
        this.say('love_ready');
      }
    }
  }

  triggerLoveBeam() {
    const S = this.S;
    if (!S.love_ready || S.beam || S.state !== 'play') return false;
    S.love_ready = false;
    S.love = 0;
    S.beam = { t: 0 };
    S.stats.beams += 1;
    this.addHeart('love_fire');
    this.sfx('love_fire', 0.4);
    this.say('love_fire');
    return true;
  }

  triggerGiveLife() {
    const S = this.S;
    const [p1, p2] = S.players;
    if (!S.ask || p1.lives < 2 || !p2.out) return false;
    p1.lives -= 1;
    p2.lives = 1;
    p2.out = false;
    p2.respawn = 30;
    S.ask = null;
    S.stats.gives += 1;
    this.addHeart('give_him');
    this.sfx('give', 0.4);
    this.say('give_him');
    return true;
  }

  triggerContinue() {
    const S = this.S;
    if (S.state !== 'gameover' || S.credits <= 0) return false;
    S.credits -= 1;
    S.continues += 1;
    for (const p of S.players) {
      p.out = false;
      p.lives = T.lives;
      p.respawn = 5;
      p.alive = false;
    }
    S.ebullets = [];
    S.state = 'play';
    S.state_t = 0;
    this.sfx('credit', 0.35);
    this.say('continue');
    return true;
  }

  triggerSecret() {
    const S = this.S;
    if (S.secret_used) return false;
    S.secret_used = true;
    S.players[0].level = T.max_level;
    S.players[0].spd = Math.max(S.players[0].spd, 2);
    S.players[0].barrier = 3;
    this.addHeart('secret');
    this.sfx('secret', 0.4);
    this.say('secret');
    return true;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTs = performance.now();
    const loop = (ts) => {
      if (!this.running) return;
      const dt = Math.min(0.1, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      if (!this.paused) {
        this.acc += dt;
        const step = 1 / 60;
        let guard = 0;
        while (this.acc >= step && guard < 4) {
          this.step();
          this.acc -= step;
          guard += 1;
        }
      }
      this.draw();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  summary() {
    const S = this.S;
    return {
      score1: S.players[0].score,
      score2: S.players[1].score,
      stage: S.stats.stage_reached,
      cleared: S.stats.cleared,
      all_clear: S.stats.clear_all,
      hearts: S.hearts,
      kills1: S.stats.kills[0],
      kills2: S.stats.kills[1],
      twin: S.stats.twin,
      saves: S.stats.saves,
      gives: S.stats.gives,
      beams: S.stats.beams,
    };
  }

  _aiInput(p) {
    const S = this.S;
    if (!p.alive || p.entering > 0) return {};
    p.ai_wait -= 1;
    if (p.ai_wait <= 0) {
      p.ai_wait = 3;
      const dirs = [
        [0, 0],
        [0, -1],
        [0, 1],
        [-1, 0],
        [1, 0],
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ];
      let targetY = H / 2;
      let bestDist = 1e9;
      for (const e of S.enemies) {
        if (!e.dead && e.x > p.x + 8 && e.x < W) {
          const d = (e.x - p.x) * 0.3 + Math.abs(e.y - p.y) - (e.isBoss ? 80 : 0);
          if (d < bestDist) {
            bestDist = d;
            targetY = e.y;
          }
        }
      }
      const cap = S.items.find((c) => c.x > p.x - 16 && (p.n === 1 || c.claim === 2));
      const v = T.ship_speed[p.spd];
      let bestCost = 1e9;
      let bestD = [0, 0];
      for (const d of dirs) {
        let cost = 0;
        let nx = p.x;
        let ny = p.y;
        for (let k = 1; k <= 16; k++) {
          nx = clamp(nx + d[0] * v, 16, W - 24);
          ny = clamp(ny + d[1] * v, 10, H - 10);
          const fy = this.floorY(nx);
          const cy = this.ceilY(nx);
          if (ny > fy - 12 || ny < cy + 12) cost += 60 / k;
          for (const b of S.ebullets) {
            if (Math.abs(b.x + b.vx * k - nx) < 10 && Math.abs(b.y + b.vy * k - ny) < 10) cost += 70 / k;
          }
          for (const e of S.enemies) {
            if (!e.dead && Math.abs(e.x - S.speed * k - nx) < e.hw + 10 && Math.abs(e.y - ny) < e.hh + 8) cost += 55 / k;
          }
        }
        cost += Math.abs(ny - targetY) * 0.04 + Math.abs(nx - 110) * 0.015;
        if (cap) cost += (Math.abs(nx - cap.x) + Math.abs(ny - cap.y)) * 0.035;
        if (cost < bestCost) {
          bestCost = cost;
          bestD = d;
        }
      }
      p.ai_dir = bestD;
    }
    return {
      left: p.ai_dir[0] < 0,
      right: p.ai_dir[0] > 0,
      up: p.ai_dir[1] < 0,
      down: p.ai_dir[1] > 0,
      shot: S.enemies.length > 0 || S.boss != null,
    };
  }

  _playerInput1() {
    if (this.autoMode) {
      const inp = this._aiInput(this.S.players[0]);
      if (this.S.love_ready && !this.S.beam) this.triggerLoveBeam();
      if (this.S.ask && this.S.players[0].lives >= 2) this.triggerGiveLife();
      return inp;
    }
    const p = this.S.players[0];
    if (this.touchTarget && p.alive && p.entering <= 0) {
      const dx = this.touchTarget.x - p.x;
      const dy = this.touchTarget.y - p.y;
      return {
        left: dx < -2.5,
        right: dx > 2.5,
        up: dy < -2.5,
        down: dy > 2.5,
        shot: true,
      };
    }
    return { ...this.input, shot: true };
  }

  _spawnEvent(ev) {
    const S = this.S;
    const k = ev.k;
    if (k === 'speed') {
      S.speed = ev.v || T.scroll;
      return;
    }
    if (k === 'boss') {
      S.warning = T.warning;
      S.pendingBoss = ev.boss || 'big_heart';
      this.sfx('warning', 0.35);
      this.say('boss_warning');
      if (this.audio) this.audio.playBgm('assets/audio/arcade/bgm_boss.flac', 0.2);
      return;
    }
    if (k === 'talk') return;

    const sprMap = {
      fan: { spr: 'fan', hp: 1, score: 100, hw: 6, hh: 6, wave: true },
      rugal: { spr: 'rugal', hp: 1, score: 120, hw: 7, hh: 6, chase: true },
      garun: { spr: 'garun', hp: 1, score: 150, hw: 7, hh: 6, wave: true },
      carrier: { spr: 'carrier', hp: 2, score: 250, hw: 7, hh: 6, carrier: true, drop: ev.blue ? 'bomb' : ev.drop || 'power' },
      stone_bird: { spr: 'stone_bird', hp: 1, score: 150, hw: 7, hh: 6, wave: true, shoot: true },
      nekoai_mini: { spr: 'nekoai_mini', hp: 2, score: 200, hw: 8, hh: 9, wave: true, shoot: true },
      drone: { spr: 'drone', hp: 1, score: 150, hw: 6, hh: 6, chase: true },
      zako_jet: { spr: 'zako_jet', hp: 1, score: 160, hw: 7, hh: 5, fast: true },
      asteroid_l: { spr: 'asteroid_l', hp: 6, score: 300, hw: 14, hh: 12 },
      mine: { spr: 'mine', hp: 2, score: 200, hw: 5, hh: 5, mine: true },
      turret: { spr: 'turret', hp: 2, score: 300, hw: 7, hh: 5, ground: true, shoot: true },
      ducker: { spr: 'ducker', hp: 2, score: 220, hw: 7, hh: 7, ground: true, shoot: true },
      hatch: { spr: 'hatch', hp: 8, score: 900, hw: 14, hh: 8, ground: true, shoot: true },
      nekoai: { spr: 'nekoai', hp: 10, score: 1200, hw: 14, hh: 18, ground: true, shoot: true },
      laser_turret: { spr: 'laser_turret', hp: 4, score: 400, hw: 8, hh: 6, ground: true, shoot: true },
      wall: { spr: 'wall_block', hp: 3, score: 80, hw: 8, hh: 8, ground: true },
    };
    const def = sprMap[k];
    if (!def) return;

    const n = ev.n || 1;
    const gx = ev.at - S.scroll;
    if (def.ground) {
      const y = ev.side === 'ceil' ? this.ceilY(gx) + def.hh : this.floorY(gx) - def.hh;
      S.enemies.push({
        k,
        spr: def.spr,
        x: gx,
        y,
        y0: y,
        hp: def.hp,
        max_hp: def.hp,
        score: def.score,
        hw: def.hw,
        hh: def.hh,
        ground: true,
        side: ev.side,
        fv: ev.side === 'ceil',
        shoot: def.shoot,
        t: 0,
        fl: 0,
      });
      return;
    }

    for (let i = 0; i < n; i++) {
      const y = clamp((ev.y || H / 2) + (ev.spread ? (i - (n - 1) / 2) * ev.spread : 0), 22, H - 22);
      S.enemies.push({
        k,
        spr: def.spr,
        x: W + 18 + i * (ev.gap || 14),
        y,
        y0: y,
        hp: def.hp,
        max_hp: def.hp,
        score: def.score,
        hw: def.hw,
        hh: def.hh,
        wave: def.wave,
        chase: def.chase,
        fast: def.fast,
        shoot: def.shoot,
        mine: def.mine,
        carrier: def.carrier || (ev.capsule && i === n - 1),
        drop: def.drop || 'power',
        ph: i * 0.55,
        t: 0,
        fl: 0,
      });
    }
  }

  _spawnBoss(kind) {
    const S = this.S;
    const map = {
      big_heart: { spr: 'bh_body', coreSpr: 'bh_core', hp: 110, hw: 32, hh: 24, bonus: 10000 },
      king_nekoai: { spr: 'kn_head', coreSpr: 'kn_eye', hp: 145, hw: 38, hh: 40, bonus: 15000 },
      carousel: { spr: 'tt_body', coreSpr: 'tt_core', hp: 175, hw: 24, hh: 24, bonus: 20000 },
      brain: { spr: 'brain', coreSpr: null, hp: 140, hw: 26, hh: 22, bonus: 50000 },
    };
    const cfg = map[kind] || map.big_heart;
    const b = {
      k: kind,
      spr: cfg.spr,
      coreSpr: cfg.coreSpr,
      x: W + 54,
      y: H / 2,
      y0: H / 2,
      hp: cfg.hp,
      max_hp: cfg.hp,
      score: cfg.bonus,
      hw: cfg.hw,
      hh: cfg.hh,
      isBoss: true,
      t: 0,
      fl: 0,
    };
    S.boss = b;
    S.enemies.push(b);
    this.say('boss_' + kind);
  }

  _fire(p) {
    const S = this.S;
    const pat = PAT[clamp(p.level, 1, 10)];
    const tag = p.n === 1 ? '1' : '2';
    const spr = pat.hearts ? 'hshot' + tag : 'shot' + tag;
    const v = T.shot_speed;
    for (const deg of pat.spread) {
      if (pat.twin && deg === 0) {
        S.shots.push({ p: p.n, x: p.x + 12, y: p.y - 3, vx: v, vy: 0, dmg: 1, spr });
        S.shots.push({ p: p.n, x: p.x + 12, y: p.y + 3, vx: v, vy: 0, dmg: 1, spr });
      } else {
        const rad = (deg * Math.PI) / 180;
        S.shots.push({ p: p.n, x: p.x + 12, y: p.y, vx: Math.cos(rad) * v, vy: Math.sin(rad) * v, dmg: 1, spr });
      }
    }
    if (pat.rear) S.shots.push({ p: p.n, x: p.x - 10, y: p.y, vx: -v, vy: 0, dmg: 1, spr, fh: true });
    for (let b = 1; b <= (pat.bits || 0); b++) {
      const tp = p.trail[Math.max(0, p.trail.length - b * 8)] || [p.x - b * 14, p.y];
      S.shots.push({ p: p.n, x: tp[0] + 6, y: tp[1], vx: v, vy: 0, dmg: 1, spr });
    }
    if (p.n === 1 && S.frame % 12 === 0) this.sfx('shot', 0.14);
  }

  _killEnemy(e, who) {
    const S = this.S;
    if (e.dead) return;
    e.dead = true;
    const p = S.players[(who || 1) - 1];
    p.score += e.score || 100;
    S.stats.kills[(who || 1) - 1] += 1;
    this.addHeart('kill');

    if (who === 2 && S.players[0].alive && Math.abs(e.x - S.players[0].x) < 34 && Math.abs(e.y - S.players[0].y) < 26 && !e.isBoss) {
      S.stats.saves += 1;
      this.addHeart('save');
      this.say('save');
    }

    S.fx.push({ spr: e.isBoss ? 'explosion_l' : 'explosion_s', x: e.x, y: e.y, t: 0, max: e.isBoss ? 32 : 18 });
    this.sfx(e.isBoss ? 'boss_explode' : 'kill_s', e.isBoss ? 0.35 : 0.16);

    if (e.carrier) {
      const p1 = S.players[0];
      const p2 = S.players[1];
      const claim = p1.level <= p2.level || Math.random() < 0.65 ? 1 : 2;
      S.items.push({ x: e.x, y: e.y, kind: e.drop || 'power', claim, yielded: claim === 1, t: 0 });
      if (claim === 1) this.say('yield');
    }

    if (e.isBoss && S.boss === e) {
      S.boss = null;
      S.stats.bosses += 1;
      this.addHeart('boss_down');
      this.say('boss_down');
      if (e.k === 'carousel') {
        S.warning = 70;
        S.pendingBoss = 'brain';
      } else {
        S.state = 'clear';
        S.state_t = 0;
        S.stats.cleared += 1;
        this.addHeart('stage_clear');
        if (S.players[0].alive && S.players[1].alive) this.addHeart('both_alive');
        this.say('stage_clear');
      }
    }
  }

  _killPlayer(p) {
    const S = this.S;
    if (!p.alive || p.inv > 0) return;
    if (p.barrier > 0) {
      p.barrier -= 1;
      p.inv = 45;
      this.sfx('barrier_hit', 0.25);
      return;
    }
    p.alive = false;
    S.stats.deaths[p.n - 1] += 1;
    S.fx.push({ spr: 'explosion_l', x: p.x, y: p.y, t: 0, max: 28 });
    this.sfx('die', 0.3);
    p.level = Math.max(1, Math.ceil(p.level / 2));
    p.lives -= 1;
    this.say(p.n === 1 ? 'death1' : 'death2');

    if (p.lives <= 0) {
      const other = S.players[2 - p.n];
      if (p.n === 1 && other.lives >= 2 && !other.out) {
        other.lives -= 1;
        p.lives = 1;
        S.stats.gives += 1;
        this.addHeart('give_her');
        this.say('give_her');
        p.respawn = T.respawn;
        return;
      }
      p.out = true;
      if (p.n === 2 && other.lives >= 2 && !other.out) {
        S.ask = { t: 360 };
        this.say('ask_life');
      }
      return;
    }
    p.respawn = T.respawn;
  }

  step() {
    const S = this.S;
    S.frame += 1;
    S.state_t += 1;

    for (let i = S.fx.length - 1; i >= 0; i--) {
      S.fx[i].t += 1;
      if (S.fx[i].t >= S.fx[i].max) S.fx.splice(i, 1);
    }

    if (S.state === 'gameover' || S.state === 'ending') {
      if (S.state === 'ending' && S.state_t === 90 && this.onFinish) {
        this.onFinish(this.summary());
      }
      return;
    }

    if (S.state === 'intro' && S.state_t >= T.intro) {
      S.state = 'play';
      S.state_t = 0;
    }

    if (S.state !== 'clear') {
      S.scroll += S.speed;
      if (S.state === 'play') {
        while (S.script_i < S.script.length && S.scroll + W + 16 >= S.script[S.script_i].at) {
          this._spawnEvent(S.script[S.script_i]);
          S.script_i += 1;
        }
      }
    }

    if (S.warning > 0) {
      S.warning -= 1;
      if (S.warning === 0 && S.pendingBoss) {
        this._spawnBoss(S.pendingBoss);
        S.pendingBoss = null;
      }
    }

    const inps = [this._playerInput1(), this._aiInput(S.players[1])];
    S.players.forEach((p, idx) => {
      const inp = inps[idx];
      if (p.alive) {
        if (S.state === 'clear') {
          p.x += 2.6;
        } else if (p.entering > 0) {
          p.entering -= 1;
          p.x += (64 - p.x) * 0.09 + 0.5;
        } else {
          const v = T.ship_speed[clamp(p.spd, 0, 4)];
          let dx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
          let dy = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
          if (dx && dy) {
            dx *= 0.7071;
            dy *= 0.7071;
          }
          p.x = clamp(p.x + dx * v, 14, W - 20);
          p.y = clamp(p.y + dy * v, 10, H - 10);
          p.trail.push([p.x - 4, p.y]);
          if (p.trail.length > 48) p.trail.shift();
          if (p.inv > 0) p.inv -= 1;
          p.cool -= 1;
          if (inp.shot && p.cool <= 0 && S.state === 'play') {
            p.cool = T.shot_cool;
            this._fire(p);
          }
        }
      } else if (!p.out && p.respawn > 0) {
        p.respawn -= 1;
        if (p.respawn <= 0 && S.state !== 'clear') {
          p.alive = true;
          p.x = -16;
          p.y = p.n === 1 ? 84 : 132;
          p.entering = 36;
          p.inv = T.invulnerable;
          p.trail = [];
        }
      }
    });

    if (S.ask) {
      S.ask.t -= 1;
      if (S.ask.t <= 0) S.ask = null;
    }

    if (S.beam) {
      S.beam.t += 1;
      if (S.beam.t >= 20) {
        for (const p of S.players) {
          if (!p.alive) continue;
          S.ebullets = S.ebullets.filter((b) => !(b.x > p.x && Math.abs(b.y - p.y) < 22));
          if (S.beam.t % 4 === 0) {
            for (const e of S.enemies) {
              if (!e.dead && e.x > p.x - 4 && Math.abs(e.y - p.y) < 22 + e.hh) {
                e.hp -= e.isBoss ? 2 : 4;
                e.fl = 3;
                if (e.hp <= 0) this._killEnemy(e, p.n);
              }
            }
          }
        }
      }
      if (S.beam.t >= T.beam_time) S.beam = null;
    }

    // Update enemies
    for (let i = S.enemies.length - 1; i >= 0; i--) {
      const e = S.enemies[i];
      if (e.dead) {
        S.enemies.splice(i, 1);
        continue;
      }
      e.t += 1;
      if (e.fl > 0) e.fl -= 1;
      if (e.isBoss) {
        if (e.x > 375) e.x -= (e.x - 375) * 0.03 + 0.25;
        else if (e.k !== 'brain') {
          e.y = H / 2 + Math.sin(e.t * 0.025) * 44;
          if (e.t % 55 === 0) {
            const p = S.players[0].alive ? S.players[0] : S.players[1];
            const ang = Math.atan2(p.y - e.y, p.x - e.x);
            for (let k = -1; k <= 1; k++) {
              S.ebullets.push({
                x: e.x - 20,
                y: e.y + k * 10,
                vx: Math.cos(ang + k * 0.2) * 2.3,
                vy: Math.sin(ang + k * 0.2) * 2.3,
              });
            }
          }
        }
      } else if (e.ground) {
        e.x -= S.speed;
        e.y = e.side === 'ceil' ? this.ceilY(e.x) + e.hh : this.floorY(e.x) - e.hh;
        if (e.shoot && e.t % 95 === 45 && e.x > 50 && e.x < W - 20) {
          const p = S.players[0].alive ? S.players[0] : S.players[1];
          const ang = Math.atan2(p.y - e.y, p.x - e.x);
          S.ebullets.push({ x: e.x, y: e.y, vx: Math.cos(ang) * 1.8, vy: Math.sin(ang) * 1.8 });
        }
      } else {
        e.x -= e.fast ? 2.9 : 1.7;
        if (e.wave) e.y = e.y0 + Math.sin(e.t * 0.065 + e.ph) * 24;
        else if (e.chase) {
          const p = S.players[0].alive ? S.players[0] : S.players[1];
          e.y += clamp((p.y - e.y) * 0.03, -1.1, 1.1);
        }
        if (e.shoot && e.t === 65 && e.x < W - 15) {
          const p = S.players[0].alive ? S.players[0] : S.players[1];
          const ang = Math.atan2(p.y - e.y, p.x - e.x);
          S.ebullets.push({ x: e.x, y: e.y, vx: Math.cos(ang) * 1.9, vy: Math.sin(ang) * 1.9 });
        }
      }
      if (!e.isBoss && e.x < -40) S.enemies.splice(i, 1);
    }

    // Update shots
    for (let i = S.shots.length - 1; i >= 0; i--) {
      const s = S.shots[i];
      s.x += s.vx;
      s.y += s.vy;
      if (s.x > W + 30 || s.x < -20 || s.y < 0 || s.y > H || this.inTerrain(s.x, s.y)) {
        S.shots.splice(i, 1);
        continue;
      }
      let hit = false;
      for (const e of S.enemies) {
        if (!e.dead && Math.abs(e.x - s.x) < e.hw + 5 && Math.abs(e.y - s.y) < e.hh + 3) {
          e.hp -= s.dmg;
          e.fl = 3;
          if (e.hp <= 0) this._killEnemy(e, s.p);
          else this.sfx('hit', 0.08);
          hit = true;
          break;
        }
      }
      if (hit) S.shots.splice(i, 1);
    }

    // Update enemy bullets
    for (let i = S.ebullets.length - 1; i >= 0; i--) {
      const b = S.ebullets[i];
      b.x += b.vx;
      b.y += b.vy;
      if (b.x < -16 || b.x > W + 20 || b.y < -10 || b.y > H + 10 || this.inTerrain(b.x, b.y)) {
        S.ebullets.splice(i, 1);
      }
    }

    // Update items
    for (let i = S.items.length - 1; i >= 0; i--) {
      const c = S.items[i];
      c.t += 1;
      c.x -= S.speed * 0.8 + 0.25;
      c.y += Math.sin(c.t * 0.08) * 0.25;
      if (c.x < -20) S.items.splice(i, 1);
    }

    // Player collisions
    if (S.state !== 'clear') {
      for (const p of S.players) {
        if (!p.alive || p.entering > 0) continue;
        if (p.inv <= 0 && (this.inTerrain(p.x + 8, p.y) || this.inTerrain(p.x - 6, p.y))) {
          this._killPlayer(p);
          continue;
        }
        for (let i = S.ebullets.length - 1; i >= 0; i--) {
          const b = S.ebullets[i];
          if (p.inv <= 0 && Math.abs(b.x - p.x) < 6 && Math.abs(b.y - p.y) < 5) {
            S.ebullets.splice(i, 1);
            this._killPlayer(p);
            break;
          } else if (!b.grazed && p.n === 1 && Math.abs(b.x - p.x) < 11 && Math.abs(b.y - p.y) < 9) {
            b.grazed = true;
            this.addHeart('graze');
          }
        }
        for (const e of S.enemies) {
          if (!e.dead && p.inv <= 0 && Math.abs(e.x - p.x) < e.hw + 4 && Math.abs(e.y - p.y) < e.hh + 3) {
            this._killPlayer(p);
            break;
          }
        }
        for (let i = S.items.length - 1; i >= 0; i--) {
          const c = S.items[i];
          if (Math.abs(c.x - p.x) < 14 && Math.abs(c.y - p.y) < 11) {
            S.items.splice(i, 1);
            if (c.kind === 'bomb') {
              for (const e of S.enemies) if (!e.isBoss) this._killEnemy(e, p.n);
              S.ebullets = [];
              this.sfx('blue_bomb', 0.35);
            } else if (c.kind === 'speed') {
              p.spd = Math.min(T.max_speed, p.spd + 1);
              p.score += 300;
              this.sfx('speedup', 0.28);
            } else {
              p.chips += 1;
              if (p.level < T.max_level && p.chips >= (NEED[p.level] || 1)) {
                p.chips = 0;
                p.level += 1;
                if (p.level === T.max_level) p.barrier = 3;
                this.say('level_up');
              } else if (p.level >= T.max_level) {
                p.barrier = Math.min(3, p.barrier + 1);
              }
              p.score += 500;
              this.sfx('powerup', 0.3);
            }
            if (p.n === 1 && c.yielded) {
              S.stats.yields += 1;
              this.addHeart('yield');
            }
          }
        }
      }
    }

    if (S.state === 'play' && S.players[0].alive && S.players[1].alive) {
      S.together_t += 1;
      if (S.together_t % 1800 === 0) this.addHeart('together');
    }

    if (S.state === 'clear' && S.state_t >= T.clear) {
      if (S.stage >= 3) {
        S.state = 'ending';
        S.state_t = 0;
        S.stats.clear_all = true;
        this.say('all_clear');
      } else {
        for (const p of S.players) {
          if (p.out) {
            p.out = false;
            p.lives = 1;
          }
        }
        this.loadStage(S.stage + 1);
      }
    }

    const anyAlive = S.players.some((p) => p.alive || (!p.out && p.respawn > 0));
    if (S.state !== 'clear' && S.state !== 'ending' && !anyAlive && S.state !== 'gameover') {
      S.state = 'gameover';
      S.state_t = 0;
      this.say('gameover');
    }
  }

  _drawSprite(sid, frame, cx, cy, flipV = false) {
    const spr = ARCADE_SHEET && ARCADE_SHEET.sprites && ARCADE_SHEET.sprites[sid];
    if (!spr || !this.sheetsLoaded) return false;
    const img = this.sheets[(spr.p || 1) - 1];
    if (!img || !img.complete) return false;
    const fCount = Math.max(1, Math.floor(spr.f.length / 2));
    const fi = ((Math.floor(frame) % fCount) + fCount) % fCount;
    const sx = spr.f[fi * 2];
    const sy = spr.f[fi * 2 + 1];
    const sw = spr.w * 4;
    const sh = spr.h * 4;
    const ctx = this.ctx;
    if (flipV) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, -1);
      ctx.drawImage(img, sx, sy, sw, sh, -spr.w / 2, -spr.h / 2, spr.w, spr.h);
      ctx.restore();
    } else {
      ctx.drawImage(img, sx, sy, sw, sh, cx - spr.w / 2, cy - spr.h / 2, spr.w, spr.h);
    }
    return true;
  }

  draw() {
    const ctx = this.ctx;
    const S = this.S;
    ctx.imageSmoothingEnabled = false;

    // Deep space background + scrolling starfield
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, S.stage === 2 ? '#160c28' : S.stage === 3 ? '#071426' : '#0b0a1c');
    bgGrad.addColorStop(1, '#1d102a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < 42; i++) {
      const speed = (i % 3) + 1;
      const sx = ((i * 97 - S.scroll * speed * 0.35) % W + W) % W;
      const sy = (i * 53) % H;
      ctx.fillStyle = i % 5 === 0 ? '#ff9ad5' : i % 3 === 0 ? '#7be3ff' : '#ffffff';
      ctx.fillRect(Math.floor(sx), sy, speed > 2 ? 2 : 1, 1);
    }

    // Terrain
    const terrainColor = S.stage === 2 ? '#6e4796' : S.stage === 3 ? '#2c769e' : '#9c3f63';
    const terrainEdge = S.stage === 2 ? '#c293f2' : S.stage === 3 ? '#6be2ff' : '#ff8fb8';
    ctx.fillStyle = terrainColor;
    for (let x = 0; x < W; x += 4) {
      const fy = this.floorY(x);
      const cy = this.ceilY(x);
      if (fy < H) {
        ctx.fillStyle = terrainColor;
        ctx.fillRect(x, fy, 4, H - fy);
        ctx.fillStyle = terrainEdge;
        ctx.fillRect(x, fy, 4, 2);
      }
      if (cy > 0) {
        ctx.fillStyle = terrainColor;
        ctx.fillRect(x, 0, 4, cy);
        ctx.fillStyle = terrainEdge;
        ctx.fillRect(x, cy - 2, 4, 2);
      }
    }

    // Love Twin Beam
    if (S.beam && S.beam.t >= 18) {
      for (const p of S.players) {
        if (!p.alive) continue;
        const grad = ctx.createLinearGradient(0, p.y - 18, 0, p.y + 18);
        grad.addColorStop(0, 'rgba(255,105,180,0.15)');
        grad.addColorStop(0.5, 'rgba(255,235,250,0.92)');
        grad.addColorStop(1, 'rgba(110,225,255,0.2)');
        ctx.fillStyle = grad;
        ctx.fillRect(p.x + 8, p.y - 16, W - p.x, 32);
      }
    }

    // Items
    for (const c of S.items) {
      const sid = c.kind === 'bomb' ? 'item_bomb' : c.kind === 'speed' ? 'item_speed' : 'item_power';
      if (!this._drawSprite(sid, Math.floor(c.t / 6), c.x, c.y)) {
        ctx.fillStyle = c.kind === 'bomb' ? '#5ec8ff' : c.kind === 'speed' ? '#ffe066' : '#ff5e9c';
        ctx.beginPath();
        ctx.arc(c.x, c.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Enemies
    for (const e of S.enemies) {
      const sprName = e.fl > 0 && ARCADE_SHEET.sprites[e.spr + '_flash'] ? e.spr + '_flash' : e.spr;
      if (!this._drawSprite(sprName, Math.floor(e.t / 6), e.x, e.y, e.fv)) {
        ctx.fillStyle = e.fl > 0 ? '#ffffff' : e.isBoss ? '#ff4f8b' : '#ff9e64';
        ctx.fillRect(e.x - e.hw, e.y - e.hh, e.hw * 2, e.hh * 2);
      }
      if (e.coreSpr) this._drawSprite(e.coreSpr, Math.floor(e.t / 5), e.x - 10, e.y);
      if (e.isBoss) {
        // Boss HP bar
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(W / 2 - 70, 8, 140, 5);
        ctx.fillStyle = '#ff5a9d';
        ctx.fillRect(W / 2 - 69, 9, Math.max(0, (138 * e.hp) / e.max_hp), 3);
      }
    }

    // Player shots
    for (const s of S.shots) {
      if (!this._drawSprite(s.spr, 0, s.x, s.y)) {
        ctx.fillStyle = s.p === 1 ? '#7be8ff' : '#ff8fd0';
        ctx.fillRect(s.x - 4, s.y - 1, 8, 3);
      }
    }

    // Players & Bits
    for (const p of S.players) {
      if (!p.alive) continue;
      if (p.inv > 0 && Math.floor(p.inv / 3) % 2 === 1) continue;
      const pat = PAT[clamp(p.level, 1, 10)];
      for (let b = 1; b <= (pat.bits || 0); b++) {
        const tp = p.trail[Math.max(0, p.trail.length - b * 8)] || [p.x - b * 14, p.y];
        if (!this._drawSprite('option' + p.n, Math.floor(S.frame / 6), tp[0], tp[1])) {
          ctx.fillStyle = '#ff7eb9';
          ctx.fillRect(tp[0] - 3, tp[1] - 3, 6, 6);
        }
      }
      const shipSpr = p.n === 1 ? 'ship1' : 'ship2';
      if (!this._drawSprite(shipSpr, 1, p.x, p.y)) {
        ctx.fillStyle = p.n === 1 ? '#57d9ff' : '#ff77c8';
        ctx.fillRect(p.x - 8, p.y - 4, 16, 8);
      }
      if (p.barrier > 0) {
        ctx.strokeStyle = p.n === 1 ? 'rgba(110,235,255,0.75)' : 'rgba(255,140,210,0.75)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Enemy bullets
    for (const b of S.ebullets) {
      if (!this._drawSprite('ebullet', Math.floor(S.frame / 4), b.x, b.y)) {
        ctx.fillStyle = '#ffdf6b';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Explosions
    for (const f of S.fx) {
      if (!this._drawSprite(f.spr, Math.floor((f.t / f.max) * 6), f.x, f.y)) {
        ctx.fillStyle = 'rgba(255,180,120,0.7)';
        ctx.beginPath();
        ctx.arc(f.x, f.y, 6 + f.t * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // HUD Overlay on Canvas
    ctx.fillStyle = 'rgba(10, 8, 22, 0.65)';
    ctx.fillRect(0, H - 18, W, 18);
    ctx.font = 'bold 10px monospace';
    ctx.fillStyle = '#6fe6ff';
    ctx.fillText(`1P ♥${Math.max(0, S.players[0].lives)} LV${S.players[0].level} ${String(S.players[0].score).padStart(6, '0')}`, 8, H - 5);
    ctx.fillStyle = '#ff8ed4';
    ctx.fillText(
      `2P(${this.partnerName}) ♥${Math.max(0, S.players[1].lives)} LV${S.players[1].level} ${String(S.players[1].score).padStart(6, '0')}`,
      180,
      H - 5
    );
    ctx.fillStyle = '#ffd66b';
    ctx.fillText(`💗×${S.hearts} LOVE:${Math.floor(S.love)}%`, 376, H - 5);

    // State Banners
    if (S.state === 'intro') {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, H / 2 - 22, W, 44);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`STAGE ${S.stage} — ${S.stageName || ''}`, W / 2, H / 2 + 5);
      ctx.textAlign = 'left';
    } else if (S.warning > 0) {
      if (Math.floor(S.warning / 8) % 2 === 0) {
        ctx.fillStyle = 'rgba(190, 20, 60, 0.55)';
        ctx.fillRect(0, H / 2 - 18, W, 36);
        ctx.fillStyle = '#fff0f5';
        ctx.font = 'bold 15px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('⚠ WARNING! BOSS APPROACHING ⚠', W / 2, H / 2 + 5);
        ctx.textAlign = 'left';
      }
    } else if (S.state === 'clear') {
      ctx.fillStyle = 'rgba(20, 12, 36, 0.65)';
      ctx.fillRect(0, H / 2 - 20, W, 40);
      ctx.fillStyle = '#ffe28a';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`STAGE ${S.stage} CLEAR! ✨`, W / 2, H / 2 + 5);
      ctx.textAlign = 'left';
    } else if (S.state === 'ending') {
      ctx.fillStyle = 'rgba(30, 12, 46, 0.78)';
      ctx.fillRect(0, H / 2 - 26, W, 52);
      ctx.fillStyle = '#ff9ed2';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`ALL STAGES CLEAR!! 💗 +${S.hearts} HEARTS`, W / 2, H / 2 + 6);
      ctx.textAlign = 'left';
    } else if (S.state === 'gameover') {
      ctx.fillStyle = 'rgba(10, 6, 18, 0.82)';
      ctx.fillRect(0, H / 2 - 28, W, 56);
      ctx.fillStyle = '#ff6d8e';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(S.credits > 0 ? `GAME OVER — CREDITS: ${S.credits}` : 'GAME OVER', W / 2, H / 2 + 4);
      ctx.textAlign = 'left';
    }
  }
}
