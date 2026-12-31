// Complete Mobile Touch Dishwashing Minigame (炒飯の弟子 / scripts/work.luau)
import { WorkRules } from './rules/work_rules.js';
import { clamp } from './rules/i18n_strings.js';

const STAIN_IMAGES = {
  grime: ['./assets/work/dish-grime.png', './assets/work/dish-grime.png'],
  oil: ['./assets/work/dish-oil.png', './assets/work/stains/grease.png'],
  rice: ['./assets/work/dish-rice.png', './assets/work/dish-rice.png'],
  sauce: ['./assets/work/stains/sauce.png', './assets/work/stains/sauce.png'],
  burnt: ['./assets/work/stains/burnt_a.png', './assets/work/stains/burnt_b.png'],
  crust: ['./assets/work/stains/crust.png', './assets/work/stains/crust.png'],
};

export class WorkController {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('work_root');
    this.phase = 'lobby';
    this.shift = null;
    this.rafId = 0;
  }

  t(zh, ja) {
    return this.app.lang === 'ja' ? ja : zh;
  }

  open() {
    this.stopLoop();
    this.phase = 'lobby';
    this.app.setBackground('assets/backgrounds/kitchen.jpg');
    this.app.audio.playBgm('assets/audio/home.flac', 0.14);
    this.renderLobby();
  }

  stopLoop() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  renderLobby() {
    const s = this.app.state;
    const m = this.app.master;
    const prog = WorkRules.progress(m, s);
    const kit = WorkRules.kit(m, s);
    const badgeSrc = `./assets/work/badges/badge_${clamp(prog.rank, 1, 12)}.png`;
    const dexRows = WorkRules.dex(m);
    const dexFound = dexRows.filter((d) => WorkRules.dex_count(s, d.id) > 0).length;

    this.root.innerHTML = `
      <div class="work-card glass-card">
        <div class="work-rank-header">
          <img class="work-rank-badge" src="${badgeSrc}" alt="" />
          <div style="flex:1">
            <span class="eyebrow">RANK ${prog.rank} / 12 · ${prog.row.title_en || 'KITCHEN'}</span>
            <h2 style="font-size:20px">${prog.row.title}</h2>
            <span style="font-size:11px;color:var(--gold)">
              ${prog.next ? `${this.t('距下一段位', '次の肩書')}「${prog.next.title}」: ¥${prog.left.toLocaleString()}` : this.t('已登顶洗碗之神！', '最高ランク到達！')}
            </span>
          </div>
        </div>
        <div class="cond-track" style="height:6px;margin-top:8px">
          <div class="cond-fill hunger" style="width:${(prog.frac * 100).toFixed(1)}%"></div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11px;color:#d6c0c8;margin-top:5px">
          <span>${this.t('累计工资', '累計給料')}: ¥${prog.income.toLocaleString()}</span>
          <span>${this.t('最高纪录', 'ハイスコア')}: ¥${(s.best_shift || 0).toLocaleString()} (${s.best_dishes || 0}${this.t('盘', '枚')})</span>
        </div>
      </div>

      <div class="work-card glass-card" style="flex:1;display:flex;flex-direction:column;justify-content:space-between;text-align:center">
        <div>
          <span class="eyebrow">TODAY'S SHIFT · 炒飯の弟子</span>
          <h2 style="font-size:21px;margin:4px 0">${this.t('手指擦一擦，盘子亮晶晶', 'こすって、ぴかぴか。')}</h2>
          <p style="font-size:12px;color:#dec8d0">
            ${kit.hungry ? `<span style="color:#ff93a8">${this.t('⚠ 当前空腹：擦洗力减半', '⚠ 空腹のためこする力半分')}</span>` : this.t('按住或连点餐具污渍即可快速刷洗！', 'タップまたはドラッグで汚れを落とそう！')}
          </p>
        </div>

        <div style="position:relative;margin:8px auto;width:136px;height:136px;border-radius:50%;background:radial-gradient(circle,rgba(255,220,185,0.22),transparent 70%)">
          <img src="./assets/work/dishes/fried_rice.png" style="width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 8px 18px rgba(0,0,0,0.6))" alt="" />
          <img src="./${kit.sponge.image}" style="position:absolute;right:-8px;bottom:-4px;width:58px;height:58px;object-fit:contain;filter:drop-shadow(0 4px 10px rgba(0,0,0,0.65))" alt="" />
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-bottom:10px">
          <div style="padding:7px;border-radius:10px;background:rgba(255,255,255,0.06)">
            <span style="display:block;font-size:10px;color:#cbb5bc">${this.t('基础单价', '基本単価')}</span>
            <strong style="font-size:15px;color:var(--gold)">¥${prog.row.unit.toLocaleString()}</strong>
          </div>
          <div style="padding:7px;border-radius:10px;background:rgba(255,255,255,0.06)">
            <span style="display:block;font-size:10px;color:#cbb5bc">${this.t('班次时长', '制限時間')}</span>
            <strong style="font-size:15px">${prog.row.seconds}s</strong>
          </div>
          <div style="padding:7px;border-radius:10px;background:rgba(255,255,255,0.06)">
            <span style="display:block;font-size:10px;color:#cbb5bc">${this.t('当前海绵', 'スポンジ')}</span>
            <strong style="font-size:12px;color:#ffd2e2">${kit.sponge.name}</strong>
          </div>
        </div>

        <button id="btn_work_start" class="primary-cta-btn" style="justify-content:center;text-align:center;margin-bottom:6px">
          <div class="cta-text" style="text-align:center">
            <strong>🧽 ${this.t('开始洗碗打工', 'お仕事、はじめる')}</strong>
            <span>${this.t('消耗 3小时 · 饱腹 −25 / 精神 −20', '3時間 · お腹 −25 / 精神 −20')}</span>
          </div>
        </button>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <button id="btn_work_tools" class="quiet-cta-btn">
            <span>🧰 ${this.t('工具商店', '道具箱')}</span>
            <strong>${this.t('海绵 / 洗碗机', 'スポンジ・食洗機')}</strong>
          </button>
          <button id="btn_work_dex" class="quiet-cta-btn">
            <span>📖 ${this.t('餐具图鉴', '洗い物図鑑')}</span>
            <strong>${dexFound} / ${dexRows.length}</strong>
          </button>
        </div>
      </div>

      <div class="city-bottom-bar">
        <button id="btn_work_leave" class="pill-back-btn">← ${this.t('离开后厨', '戻る')}</button>
        <div style="display:flex;align-items:center;gap:6px;padding:5px 10px;border-radius:99px;background:rgba(22,16,30,0.85)">
          <img src="./assets/work/ui/owner.png" style="width:24px;height:24px;border-radius:50%;object-fit:cover" alt="" />
          <span style="font-size:11px;color:#f2dce3">${this.t('店主：今天也拜托你啦！', '店主：よし、今日も頼むぞ！')}</span>
        </div>
      </div>
    `;

    this.root.querySelector('#btn_work_start').onclick = () => this.startShift();
    this.root.querySelector('#btn_work_tools').onclick = () => this.openToolsModal();
    this.root.querySelector('#btn_work_dex').onclick = () => this.openDexModal();
    this.root.querySelector('#btn_work_leave').onclick = () => {
      this.app.audio.play('ui_tap');
      this.app.navigate(this.app.workReturnTo || 'home');
    };
  }

  openToolsModal() {
    const s = this.app.state;
    const m = this.app.master;
    const tools = WorkRules.tools(m).filter((t) => t.price > 0);
    const html = `
      <div class="item-card-list">
        ${tools
          .map((tool) => {
            const owned = WorkRules.owns(s, tool.id);
            const reason = WorkRules.tool_reason(s, m, tool.id);
            return `
              <div class="item-row">
                <img class="item-thumb" src="./${tool.image}" style="object-fit:contain;padding:4px" alt="" />
                <div class="item-info">
                  <strong>${tool.name} ${owned ? `<span style="color:#8ef0b8;font-size:11px">(${this.t('已拥有', '所持済')})</span>` : ''}</strong>
                  <p>${tool.description || ''}</p>
                  <span class="item-effect-tag">${tool.effect || `Power ×${tool.power}`}</span>
                </div>
                <button class="item-act-btn" data-buy-tool="${tool.id}" ${reason ? 'disabled' : ''}>
                  ${owned ? '✓' : `¥${tool.price.toLocaleString()}`}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
    this.app.openCustomModal('KITCHEN TOOLS', this.t('后厨工具箱', '道具箱でお買い物'), html, (body) => {
      body.querySelectorAll('[data-buy-tool]').forEach((btn) => {
        btn.onclick = () => {
          const id = btn.getAttribute('data-buy-tool');
          const err = WorkRules.buy_tool(s, m, id);
          if (err) {
            this.app.toast(err);
            this.app.audio.play('ui_denied');
            return;
          }
          this.app.audio.play('shop_purchase_el_v1');
          this.app.save();
          this.app.refreshHud();
          this.openToolsModal();
          this.renderLobby();
        };
      });
    });
  }

  openDexModal() {
    const s = this.app.state;
    const m = this.app.master;
    const rows = WorkRules.dex(m);
    const html = `
      <div class="item-card-list">
        ${rows
          .map((d) => {
            const cnt = WorkRules.dex_count(s, d.id);
            return `
              <div class="item-row" style="${cnt === 0 ? 'opacity:0.5' : ''}">
                <img class="item-thumb" src="./${d.image}" style="object-fit:contain;padding:4px" alt="" />
                <div class="item-info">
                  <strong>${cnt > 0 ? d.label || d.name : '？？？'} <span style="font-size:11px;color:var(--gold)">×${d.mult}</span></strong>
                  <p>${cnt > 0 ? d.flavor || '' : this.t(`段位 ${d.rank} 解锁`, `段階 ${d.rank} で登場`)}</p>
                  <span class="item-effect-tag">${this.t('已洗净', '洗った数')}: ${cnt} ${this.t('件', '枚')}</span>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
    this.app.openCustomModal('DISH DEX', this.t('洗い物图鉴', '洗い物図鑑'), html);
  }

  startShift() {
    const s = this.app.state;
    const m = this.app.master;
    const hungryBefore = WorkRules.hungry(m, s);
    const err = WorkRules.start(s, m);
    if (err) {
      this.app.toast(err);
      this.app.audio.play('ui_denied');
      return;
    }
    this.app.save();
    this.app.refreshHud();
    this.app.audio.play('ui_confirm');

    const rank = s.work_rank || 1;
    const rankRow = WorkRules.rank_row(m, rank);
    const kit = WorkRules.kit(m, s, hungryBefore);

    this.phase = 'shift';
    this.shift = {
      rank,
      rankRow,
      kit,
      timeLeft: rankRow.seconds,
      pay: 0,
      count: 0,
      tallies: {},
      foam: kit.detergent ? WorkRules.FOAM_MAX : 0,
      fever: 0,
      feverLeft: 0,
      rushLeft: 0,
      whim: Math.random() < 0.16,
      giantTaken: false,
      main: null,
      soak: [],
      machine: [],
      pressing: false,
      lastPt: null,
    };

    this.root.innerHTML = `
      <div class="work-card glass-card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div>
            <span class="eyebrow">${rankRow.title} · ${this.shift.whim ? '🔥 店主心血来潮 ×2.0!' : 'SHIFT LIVE'}</span>
            <strong id="wk_pay" style="font-size:24px;color:var(--gold)">¥0</strong>
            <span id="wk_cnt" style="font-size:12px;color:#e3cbd3;margin-left:6px">0 ${this.t('盘', '枚')}</span>
          </div>
          <div style="text-align:right">
            <span style="display:block;font-size:10px;color:#cbb5bc">${this.t('剩余秒数', '残り秒')}</span>
            <strong id="wk_timer" style="font-size:24px;color:#fff">${rankRow.seconds}s</strong>
          </div>
        </div>
        <div class="cond-track" style="height:6px;margin-top:6px">
          <div id="wk_fever_bar" class="cond-fill spirit" style="width:0%;background:linear-gradient(90deg,#ff6b9d,#ffd166)"></div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:10px;margin-top:3px;color:#e6c9d2">
          <span id="wk_fever_lbl">FEVER 0%</span>
          <span id="wk_foam_lbl">${kit.detergent ? `🫧 ${this.t('泡沫', '泡')} 100%` : ''}</span>
        </div>
      </div>

      <div id="wk_stage" class="work-dish-stage glass-card">
        <div style="position:absolute;top:10px;left:12px;right:12px;display:flex;justify-content:space-between;font-size:12px">
          <strong id="wk_dish_name"></strong>
          <span id="wk_dish_price" style="color:var(--gold)"></span>
        </div>
        <div id="wk_dish_box" class="work-dish-box">
          <img id="wk_dish_img" class="work-dish-img" src="" alt="" />
          <div id="wk_stains_layer"></div>
        </div>
        <img id="wk_sponge_cursor" class="work-sponge-cursor hidden" src="./${kit.sponge.image}" alt="" />
        <div style="position:absolute;bottom:8px;font-size:11px;color:#dec8d0">
          ${this.t('在污渍上滑动或连续点击刷净！', '汚れをこするかタップして落とそう！')}
        </div>
      </div>

      <div class="work-stations-row">
        <button id="btn_wk_pump" class="station-btn" ${kit.detergent ? '' : 'disabled'}>
          <img src="./assets/work/ui/detergent.png" alt="" />
          <span>${this.t('挤洗洁精', '洗剤ポンプ')}</span>
        </button>
        <button id="btn_wk_soak" class="station-btn" ${kit.soak > 0 ? '' : 'disabled'}>
          <img src="./assets/work/ui/soak_tray.png" alt="" />
          <span id="lbl_wk_soak">${this.t('浸泡槽', 'つけ置き')} (0/${kit.soak})</span>
        </button>
        <button id="btn_wk_machine" class="station-btn" ${kit.machine ? '' : 'disabled'}>
          <img src="./assets/work/tools/dishwasher.png" alt="" />
          <span id="lbl_wk_mach">${this.t('洗碗机', '食洗機')} (0/${kit.machine ? kit.machine_cap : 0})</span>
        </button>
      </div>
    `;

    this._bindShiftEvents();
    this._spawnNextMain();

    let last = performance.now();
    const tick = (now) => {
      if (this.phase !== 'shift') return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      this._updateShift(dt);
      if (this.phase === 'shift') this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _newDishItem() {
    const sh = this.shift;
    const dish = WorkRules.draw(this.app.master, this.app.state, sh.rank, Math.random(), Math.random(), sh.giantTaken);
    if (dish.id === 'giant') sh.giantTaken = true;
    return {
      dish,
      stains: WorkRules.stains(dish, Math.random),
      soft: 0,
      timer: 0,
    };
  }

  _spawnNextMain() {
    this.shift.main = this._newDishItem();
    this._renderMainDish();
  }

  _renderMainDish() {
    const item = this.shift.main;
    if (!item) return;
    const img = this.root.querySelector('#wk_dish_img');
    const nameEl = this.root.querySelector('#wk_dish_name');
    const priceEl = this.root.querySelector('#wk_dish_price');
    const layer = this.root.querySelector('#wk_stains_layer');
    img.src = './' + item.dish.image;
    nameEl.textContent = item.dish.label || item.dish.name || '';
    const mult = this._currentPayMult();
    priceEl.textContent = `¥${WorkRules.pay(this.app.master, this.shift.rank, item.dish, mult).toLocaleString()}`;
    layer.innerHTML = item.stains
      .map((st) => {
        const pair = STAIN_IMAGES[st.kind] || STAIN_IMAGES.grime;
        const src = pair[st.variant === 2 ? 1 : 0];
        const px = Math.round(clamp(st.size * 240, 32, 128));
        return `<img class="work-stain-img" data-stain-id="${st.id}" src="${src}" style="left:${(st.x * 100).toFixed(1)}%;top:${(st.y * 100).toFixed(1)}%;width:${px}px;height:${px}px;transform:translate(-50%,-50%) rotate(${st.rot.toFixed(0)}deg);opacity:1" alt="" />`;
      })
      .join('');
  }

  _currentPayMult() {
    const sh = this.shift;
    let b = sh.kit.pay;
    if (sh.feverLeft > 0) b *= WorkRules.FEVER_PAY;
    if (sh.whim) b *= WorkRules.WHIM_PAY;
    return b;
  }

  _bindShiftEvents() {
    const stage = this.root.querySelector('#wk_stage');
    const box = this.root.querySelector('#wk_dish_box');
    const cursor = this.root.querySelector('#wk_sponge_cursor');

    const localCoords = (clientX, clientY) => {
      const r = box.getBoundingClientRect();
      return {
        nx: (clientX - r.left) / Math.max(1, r.width),
        ny: (clientY - r.top) / Math.max(1, r.height),
        sx: clientX - stage.getBoundingClientRect().left,
        sy: clientY - stage.getBoundingClientRect().top,
      };
    };

    stage.addEventListener('pointerdown', (e) => {
      stage.setPointerCapture(e.pointerId);
      const pt = localCoords(e.clientX, e.clientY);
      this.shift.pressing = true;
      this.shift.lastPt = pt;
      cursor.classList.remove('hidden');
      cursor.style.left = pt.sx + 'px';
      cursor.style.top = pt.sy + 'px';
      // Mobile tap instant arc scrub!
      this._scrubPoint(pt.nx, pt.ny, WorkRules.TAP_STROKE);
    });

    stage.addEventListener('pointermove', (e) => {
      if (!this.shift.pressing) return;
      const pt = localCoords(e.clientX, e.clientY);
      cursor.style.left = pt.sx + 'px';
      cursor.style.top = pt.sy + 'px';
      const prev = this.shift.lastPt || pt;
      // Convert normalized dish fraction to logical 1920x1080 dish pixels (~520px dish diameter)
      const distPx = clamp(Math.hypot(pt.nx - prev.nx, pt.ny - prev.ny) * 560, 0, WorkRules.STROKE_CLAMP);
      this.shift.lastPt = pt;
      if (distPx > 1) this._scrubPoint(pt.nx, pt.ny, distPx);
    });

    const endPress = () => {
      if (!this.shift) return;
      this.shift.pressing = false;
      cursor.classList.add('hidden');
    };
    stage.addEventListener('pointerup', endPress);
    stage.addEventListener('pointercancel', endPress);

    this.root.querySelector('#btn_wk_pump').onclick = () => {
      const sh = this.shift;
      if (!sh.kit.detergent) return;
      sh.foam = Math.min(WorkRules.FOAM_MAX, sh.foam + sh.kit.foam_pump);
      this.app.audio.play('work_pump', 0.35);
    };

    this.root.querySelector('#btn_wk_soak').onclick = () => {
      const sh = this.shift;
      if (sh.kit.soak <= 0 || !sh.main) return;
      if (sh.soak.length > 0 && (sh.soak[0].soft >= 0.9 || sh.soak.length >= sh.kit.soak)) {
        sh.soak.sort((a, b) => b.soft - a.soft);
        const ready = sh.soak.shift();
        sh.soak.push(sh.main);
        sh.main = ready;
      } else if (sh.soak.length < sh.kit.soak) {
        sh.soak.push(sh.main);
        sh.main = this._newDishItem();
      }
      this.app.audio.play('work_splash_on', 0.3);
      this._renderMainDish();
    };

    this.root.querySelector('#btn_wk_machine').onclick = () => {
      const sh = this.shift;
      if (!sh.kit.machine || !sh.main || sh.machine.length >= sh.kit.machine_cap) return;
      sh.main.timer = WorkRules.machine_seconds(sh.kit);
      sh.machine.push(sh.main);
      this.app.audio.play('work_ding', 0.3);
      this._spawnNextMain();
    };
  }

  _scrubPoint(nx, ny, strokePx) {
    const sh = this.shift;
    const item = sh.main;
    if (!item) return;
    const reach = 0.22 * sh.kit.width;
    const hasFoam = sh.foam > 0;
    const power = sh.kit.power * (sh.feverLeft > 0 ? WorkRules.FEVER_POWER : 1);
    let hitDirt = false;

    for (const st of item.stains) {
      if (st.left <= 0) continue;
      const d = Math.hypot(st.x - nx, st.y - ny);
      if (d <= reach + st.size * 0.5) {
        hitDirt = true;
        const eff = WorkRules.hand_eff(sh.kit, item.dish, st.kind, item.soft, hasFoam);
        st.left = Math.max(0, st.left - WorkRules.HAND_RATE * strokePx * power * eff * 1.45);
        if (st.left <= st.hp * WorkRules.SNAP) st.left = 0;
      }
    }

    if (hasFoam) {
      sh.foam = Math.max(0, sh.foam - strokePx * WorkRules.FOAM_DRAIN * sh.kit.foam_drain);
    }
    if (hitDirt && sh.feverLeft <= 0) {
      sh.fever = Math.min(1, sh.fever + strokePx * WorkRules.FEVER_FILL * 1.4);
      if (sh.fever >= 1) {
        sh.fever = 0;
        sh.feverLeft = WorkRules.FEVER_TIME;
        this.app.audio.play('work_fever', 0.35);
      }
    }

    this._syncStainDom(item);
    if (WorkRules.dirt_left(item.stains) <= 0) {
      this._completeDish(item);
      this._spawnNextMain();
    }
  }

  _syncStainDom(item) {
    for (const st of item.stains) {
      const el = this.root.querySelector(`[data-stain-id="${st.id}"]`);
      if (el) el.style.opacity = clamp(st.left / Math.max(0.01, st.hp), 0, 1).toFixed(2);
    }
  }

  _completeDish(item) {
    const sh = this.shift;
    const earned = WorkRules.pay(this.app.master, sh.rank, item.dish, this._currentPayMult());
    WorkRules.credit(this.app.state, item.dish, earned);
    sh.pay += earned;
    sh.count += 1;
    sh.tallies[item.dish.id] = sh.tallies[item.dish.id] || { dish: item.dish, count: 0, sum: 0 };
    sh.tallies[item.dish.id].count += 1;
    sh.tallies[item.dish.id].sum += earned;
    this.app.audio.play('work_sparkle', 0.28);
    this.app.audio.play('work_coin_1', 0.25);
  }

  _updateShift(dt) {
    const sh = this.shift;
    sh.timeLeft = Math.max(0, sh.timeLeft - dt);
    if (sh.feverLeft > 0) sh.feverLeft = Math.max(0, sh.feverLeft - dt);

    if (sh.main && sh.kit.hot) {
      WorkRules.hot_wash(sh.kit, sh.main, dt, sh.foam > 0);
      this._syncStainDom(sh.main);
      if (WorkRules.dirt_left(sh.main.stains) <= 0) {
        this._completeDish(sh.main);
        this._spawnNextMain();
      }
    }

    for (const item of sh.soak) {
      item.soft = clamp(item.soft + dt * 0.28, 0, 1);
      for (const st of item.stains) {
        st.left = Math.max(0, st.left - WorkRules.SOAK_RATE * dt);
        if (st.left <= st.hp * WorkRules.SNAP) st.left = 0;
      }
    }

    for (let i = sh.machine.length - 1; i >= 0; i--) {
      sh.machine[i].timer -= dt;
      if (sh.machine[i].timer <= 0) {
        const done = sh.machine.splice(i, 1)[0];
        this._completeDish(done);
      }
    }

    // Update shift HUD
    const payEl = this.root.querySelector('#wk_pay');
    const cntEl = this.root.querySelector('#wk_cnt');
    const timEl = this.root.querySelector('#wk_timer');
    const fevBar = this.root.querySelector('#wk_fever_bar');
    const fevLbl = this.root.querySelector('#wk_fever_lbl');
    const foamLbl = this.root.querySelector('#wk_foam_lbl');
    const soakLbl = this.root.querySelector('#lbl_wk_soak');
    const machLbl = this.root.querySelector('#lbl_wk_mach');

    if (payEl) payEl.textContent = `¥${sh.pay.toLocaleString()}`;
    if (cntEl) cntEl.textContent = `${sh.count} ${this.t('盘', '枚')}`;
    if (timEl) timEl.textContent = `${Math.ceil(sh.timeLeft)}s`;
    if (fevBar) {
      const pct = sh.feverLeft > 0 ? (sh.feverLeft / WorkRules.FEVER_TIME) * 100 : sh.fever * 100;
      fevBar.style.width = `${pct.toFixed(1)}%`;
    }
    if (fevLbl) {
      fevLbl.textContent = sh.feverLeft > 0 ? `🔥 FEVER ×1.5 (${sh.feverLeft.toFixed(1)}s)` : `FEVER ${Math.floor(sh.fever * 100)}%`;
    }
    if (foamLbl && sh.kit.detergent) foamLbl.textContent = `🫧 ${this.t('泡沫', '泡')} ${Math.round(sh.foam)}%`;
    if (soakLbl) soakLbl.textContent = `${this.t('浸泡槽', 'つけ置き')} (${sh.soak.length}/${sh.kit.soak})`;
    if (machLbl) machLbl.textContent = `${this.t('洗碗机', '食洗機')} (${sh.machine.length}/${sh.kit.machine ? sh.kit.machine_cap : 0})`;

    if (sh.timeLeft <= 0) {
      this.finishShift();
    }
  }

  finishShift() {
    this.stopLoop();
    this.phase = 'result';
    const s = this.app.state;
    const m = this.app.master;
    const sh = this.shift;

    const newRecord = sh.pay > (s.best_shift || 0);
    s.best_shift = Math.max(s.best_shift || 0, sh.pay);
    s.best_dishes = Math.max(s.best_dishes || 0, sh.count);

    const promo = WorkRules.promote(s, m);
    this.app.scanAchievements();
    this.app.save();
    this.app.refreshHud();
    this.app.audio.play(promo ? 'jingle_promotion' : 'result_complete', 0.42);

    const rows = Object.values(sh.tallies);
    const promoRow = promo ? WorkRules.rank_row(m, promo.to) : null;

    this.root.innerHTML = `
      <div class="work-card glass-card" style="flex:1;display:flex;flex-direction:column;justify-content:space-between">
        <div style="text-align:center">
          <span class="eyebrow">SHIFT COMPLETE · おつかれさま！</span>
          <h2 style="font-size:24px;margin:4px 0">${this.t('本次打工结算', '本日のお給料')}</h2>
          <strong style="font-size:34px;color:var(--gold);display:block">¥${sh.pay.toLocaleString()}</strong>
          <span style="font-size:12px;color:#ffd0e0">
            ${this.t('共洗净', '合計')} ${sh.count} ${this.t('件餐具', '枚')} ${newRecord ? ' · ★ NEW RECORD!' : ''}
          </span>
        </div>

        ${
          promoRow
            ? `
          <div style="margin:10px 0;padding:12px;border-radius:14px;background:linear-gradient(135deg,rgba(148,96,34,0.45),rgba(58,34,26,0.65));border:1px solid var(--gold);text-align:center">
            <span class="eyebrow" style="color:var(--gold)">🎉 PROMOTION · 昇格辞令</span>
            <strong style="font-size:18px;display:block;margin-top:3px">晋升为「${promoRow.title}」！</strong>
            <span style="font-size:11px;color:#ffe6ba">基础单价提升至 ¥${promoRow.unit.toLocaleString()} · 书店与工具箱已进新货</span>
          </div>
        `
            : ''
        }

        <div class="item-card-list" style="max-height:34dvh;overflow-y:auto;margin:8px 0">
          ${
            rows.length === 0
              ? `<p style="text-align:center;color:#cbb5bc;padding:16px">${this.t('这次还没洗完盘子，下次加油！', '今回は0枚でした。次はがんばろう！')}</p>`
              : rows
                  .map(
                    (r) => `
                <div class="item-row" style="padding:7px 10px">
                  <img class="item-thumb" src="./${r.dish.image}" style="width:36px;height:36px;object-fit:contain" alt="" />
                  <div class="item-info"><strong>${r.dish.label || r.dish.name} × ${r.count}</strong></div>
                  <strong style="color:var(--gold)">¥${r.sum.toLocaleString()}</strong>
                </div>
              `
                  )
                  .join('')
          }
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <button id="btn_res_again" class="rose-cta-btn"><span>🧽 ${this.t('再打一班', 'もうひと働き')}</span><strong>3h</strong></button>
          <button id="btn_res_home" class="quiet-cta-btn"><span>🏠 ${this.t('返回大堂', 'ロビーへ')}</span><strong>OK</strong></button>
        </div>
      </div>
    `;

    this.root.querySelector('#btn_res_again').onclick = () => this.startShift();
    this.root.querySelector('#btn_res_home').onclick = () => this.renderLobby();
  }
}
