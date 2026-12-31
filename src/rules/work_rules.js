// 1:1 faithful port of scripts/work_rules.luau (371 lines)
import { Rules, Life } from './core_rules.js';
import { tr, clamp } from './i18n_strings.js';

const HAND = { grime: 1, oil: 0.75, rice: 0.5, sauce: 1, burnt: 0.22, crust: 0.1 };
const HAND_SOAKED = { burnt: 1.3, crust: 0.6 };
const FOAM = { grime: 1.35, oil: 1.5, rice: 1.2, sauce: 1.6, burnt: 1.15, crust: 1.25 };
const HOT = { grime: 0.8, oil: 1.6, rice: 0.9, sauce: 1, burnt: 0.25, crust: 0.15 };
const HOT_SOAKED = { burnt: 1, crust: 0.5 };

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

export const WorkRules = {
  HAND_RATE: 0.00041,
  BRUSH: 70,
  STROKE_CLAMP: 110,
  TAP_STROKE: 90,
  TAP_RADIUS: 34,
  TAP_STEPS: 8,
  TAP_SPEED: 1200,
  HOT_RATE: 0.025,
  SOAK_RATE: 0.012,
  SNAP: 0.06,
  FOAM_MAX: 100,
  FOAM_PUMP: 34,
  FOAM_DRAIN: 100 / 9000,
  ARRIVAL: 0.1,
  MACHINE_TIME: 6,
  FEVER_FILL: 1 / 5200,
  FEVER_TIME: 7,
  FEVER_PAY: 1.5,
  FEVER_POWER: 1.25,
  RUSH_PAY: 1.3,
  WHIM_PAY: 2,
  SYNERGY_PAY: 1.5,

  ranks(master) {
    return Object.values(master.WorkRanks || {}).sort((a, b) => a.rank - b.rank);
  },
  max_rank(master) {
    let highest = 1;
    for (const r of Object.values(master.WorkRanks || {})) highest = Math.max(highest, r.rank);
    return highest;
  },
  rank_row(master, rank) {
    const r = clamp(rank || 1, 1, this.max_rank(master));
    return master.WorkRanks[`r${String(r).padStart(2, '0')}`];
  },
  rank_for_income(master, income) {
    let best = 1;
    for (const row of this.ranks(master)) if (income >= row.threshold) best = row.rank;
    return best;
  },
  progress(master, s) {
    const rank = s.work_rank || 1;
    const row = this.rank_row(master, rank);
    const nxt = rank < this.max_rank(master) ? this.rank_row(master, rank + 1) : null;
    const income = s.work_income || 0;
    if (!nxt) return { rank, row, next: null, left: 0, frac: 1, income };
    const span = nxt.threshold - row.threshold;
    return {
      rank,
      row,
      next: nxt,
      left: Math.max(0, nxt.threshold - income),
      frac: clamp((income - row.threshold) / Math.max(1, span), 0, 1),
      income,
    };
  },
  promotion(master, s) {
    const target = this.rank_for_income(master, s.work_income || 0);
    if (target > (s.work_rank || 1)) return { from: s.work_rank || 1, to: target };
    return null;
  },
  promote(s, master) {
    const up = this.promotion(master, s);
    if (up) s.work_rank = up.to;
    return up;
  },

  book(s, id) {
    return Rules.has(s.skills || [], id);
  },
  owns(s, id) {
    return id === 'sponge_basic' || Rules.has(s.work_tools || [], id);
  },
  tools(master) {
    return Object.values(master.WorkTools || {}).sort((a, b) => a.order - b.order);
  },
  sponge(master, s) {
    let best = master.WorkTools.sponge_basic;
    for (const row of this.tools(master)) {
      if (row.kind === 'sponge' && this.owns(s, row.id) && row.power > best.power) best = row;
    }
    return best;
  },
  tool_reason(s, master, id) {
    const t = tr(master);
    const tool = master.WorkTools[id];
    if (!tool) return t.err_buy_none;
    if (this.owns(s, id)) return t.err_tool_owned;
    if ((s.work_rank || 1) < tool.rank) return t.err_tool_rank(this.rank_row(master, tool.rank).title);
    if (tool.kind === 'sponge' && this.sponge(master, s).power >= tool.power) return t.err_tool_weaker;
    if (s.money < tool.price) return t.err_no_money;
    return null;
  },
  buy_tool(s, master, id) {
    const reason = this.tool_reason(s, master, id);
    if (reason) return reason;
    s.money -= master.WorkTools[id].price;
    s.work_tools = s.work_tools || [];
    s.work_tools.push(id);
    return null;
  },
  books(master) {
    return Object.values(master.Items || {})
      .filter((it) => it.kind === 'skill' && it.tag === 'washing')
      .sort((a, b) => ((a.work_rank || 1) !== (b.work_rank || 1) ? (a.work_rank || 1) - (b.work_rank || 1) : a.order - b.order));
  },
  hungry(master, s) {
    return (s.hunger ?? 80) < Life.value(master, 'work_hunger', 25);
  },
  kit(master, s, hungryOverride = null) {
    const sponge = this.sponge(master, s);
    const b = (id) => this.book(s, id);
    const weak = hungryOverride == null ? this.hungry(master, s) : hungryOverride;
    return {
      sponge,
      power:
        sponge.power *
        (b('washing_book') ? 1.2 : 1) *
        (Life.buff(s, 'focus') ? 1.1 : 1) *
        (weak ? Life.value(master, 'work_hungry_power', 0.5) : 1),
      hungry: weak,
      width: sponge.width,
      rice: b('rice_book') ? 1.3 : 1,
      stroke: b('stroke_book'),
      detergent: b('detergent_book'),
      foam_drain: b('ratio_book') ? 1 / 1.3 : 1,
      foam_pump: this.FOAM_PUMP * (b('lather_book') ? 1.3 : 1),
      oil_foam: b('oil_book') ? 1.8 : FOAM.oil,
      pan: b('pan_book') ? 1.3 : 1,
      soak: b('tiers_book') && b('soak_book') ? 2 : b('soak_book') ? 1 : 0,
      scorch: b('scorch_book') ? 1.3 : 1,
      gold: b('gold_book'),
      hot: b('warm_book'),
      depth: b('depth_book') ? 1.3 : 1,
      flow: b('flow_book'),
      arrival: this.ARRIVAL * (b('order_book') ? 0.5 : 1),
      wok: b('wok_book') ? 1.3 : 1,
      harmony: b('harmony_book'),
      rainbow: b('prism_book'),
      machine: this.owns(s, 'dishwasher'),
      machine_time: this.MACHINE_TIME / (b('auto_book') ? 1.3 : 1),
      machine_cap: b('quad_rack_book') ? 4 : b('rack_book') ? 2 : 1,
      parallel: b('five_book') ? 1.2 : 1,
      master: b('master_book'),
      pay: b('pay_book') ? Life.value(master, 'book_pay_rate', 1.1) : 1,
    };
  },

  hand_eff(kit, dish, kind, soft, foam) {
    let e = HAND[kind] || 1;
    if (HAND_SOAKED[kind]) e = lerp(e, HAND_SOAKED[kind], soft);
    if (kind === 'rice') e *= kit.rice;
    if (kind === 'burnt') e *= kit.scorch;
    if (foam) e *= kind === 'oil' ? kit.oil_foam : FOAM[kind] || 1;
    const id = dish.id;
    if (id === 'pan' || id === 'skillet') e *= kit.pan;
    else if (id === 'pot' || id === 'stockpot' || id === 'giant') e *= kit.depth;
    else if (id === 'wok') e *= kit.wok;
    return e;
  },
  hot_eff(kit, dish, kind, soft, foam) {
    let e = HOT[kind] || 1;
    if (HOT_SOAKED[kind]) e = lerp(e, HOT_SOAKED[kind], soft);
    if (foam && kit.harmony) e *= 1.3;
    if (kit.flow) e *= 1.2;
    if (dish.id === 'wok' && kit.wok > 1) e *= 1.15;
    return e * kit.parallel;
  },
  stroke_bonus(kit, speed) {
    if (!kit.stroke) return 1;
    return 1 + 0.25 * clamp((speed - 900) / 1800, 0, 1);
  },
  hot_wash(kit, item, dt, foam) {
    if (!kit.hot) return;
    for (const stain of item.stains) {
      stain.left = Math.max(0, stain.left - this.HOT_RATE * this.hot_eff(kit, item.dish, stain.kind, item.soft, foam) * dt);
      if (stain.left <= stain.hp * this.SNAP) stain.left = 0;
    }
  },
  machine_seconds(kit) {
    return kit.machine_time / kit.parallel;
  },

  pool(master, rank) {
    const boost = Life.value(master, 'work_new_boost', 2.5);
    return Object.values(master.Dishes || {})
      .filter((d) => d.tier === 0 && d.weight > 0 && d.rank <= rank)
      .map((d) => ({ dish: d, weight: d.weight * (d.rank === rank && rank > 1 ? boost : 1) }))
      .sort((a, b) => (a.dish.rank !== b.dish.rank ? a.dish.rank - b.dish.rank : a.dish.id < b.dish.id ? -1 : 1));
  },
  draw(master, s, rank, roll = Math.random(), special = Math.random(), giantTaken = false) {
    let rare = special;
    if (rank >= 10 && !giantTaken) {
      const rate = Life.value(master, 'work_giant_rate', 0.03);
      if (rare < rate && master.Dishes.giant) return master.Dishes.giant;
      rare -= rate;
    }
    if (this.book(s, 'prism_book')) {
      const rate = Life.value(master, 'work_rainbow_rate', 0.03);
      if (rare < rate && master.Dishes.rainbow) return master.Dishes.rainbow;
      rare -= rate;
    }
    if (this.book(s, 'gold_book')) {
      const rate = Life.value(master, 'work_gold_rate', 0.06);
      if (rare < rate && master.Dishes.gold) return master.Dishes.gold;
    }
    const rows = this.pool(master, rank);
    let total = 0;
    for (const r of rows) total += r.weight;
    let at = roll * total;
    for (const r of rows) {
      at -= r.weight;
      if (at < 0) return r.dish;
    }
    return rows[rows.length - 1].dish;
  },
  pay(master, rank, dish, bonus = 1) {
    return Math.floor(this.rank_row(master, rank).unit * dish.mult * bonus + 0.5);
  },

  stains(dish, random = Math.random) {
    const out = [];
    const body = dish.body || [0.5, 0.5, 0.32, 0.32];
    const placed = [];
    const points = dish.points || [];
    let index = 0;
    for (const group of dish.stains || []) {
      for (let k = 0; k < group.n; k++) {
        let x;
        let y;
        if (points[index]) {
          [x, y] = points[index];
        } else {
          let best = [body[0], body[1]];
          let bestD = -1;
          for (let c = 0; c < 6; c++) {
            const a = random() * Math.PI * 2;
            const r = Math.sqrt(group.r0 * group.r0 + random() * (group.r1 * group.r1 - group.r0 * group.r0));
            const cx = body[0] + Math.cos(a) * r * body[2];
            const cy = body[1] + Math.sin(a) * r * body[3];
            let d = 10;
            for (const p of placed) d = Math.min(d, (p[0] - cx) ** 2 + (p[1] - cy) ** 2);
            if (d > bestD) {
              best = [cx, cy];
              bestD = d;
            }
          }
          [x, y] = best;
        }
        index += 1;
        placed.push([x, y]);
        out.push({
          id: index,
          kind: group.kind,
          hp: group.hp,
          left: group.hp,
          x,
          y,
          size: group.size * (0.88 + random() * 0.24),
          rot: random() * 360,
          variant: random() < 0.5 ? 1 : 2,
        });
      }
    }
    return out;
  },
  dirt_left(stains) {
    let left = 0;
    for (const st of stains) left += st.left;
    return left;
  },
  dirt_total(stains) {
    let total = 0;
    for (const st of stains) total += st.hp;
    return total;
  },

  start(s, master) {
    const reason = Rules.start_work(s, master);
    if (reason) return reason;
    s.work_shifts = (s.work_shifts || 0) + 1;
    return null;
  },
  dex_count(s, id) {
    for (const row of s.work_dex || []) if (row.id === id) return row.count;
    return 0;
  },
  credit(s, dish, amount) {
    s.money += amount;
    s.work_income = (s.work_income || 0) + amount;
    s.total_dishes = (s.total_dishes || 0) + 1;
    s.work_dex = s.work_dex || [];
    for (const row of s.work_dex) {
      if (row.id === dish.id) {
        row.count += 1;
        return false;
      }
    }
    s.work_dex.push({ id: dish.id, count: 1 });
    return true;
  },
  dex(master) {
    return Object.values(master.Dishes || {}).sort((a, b) => {
      const ra = a.tier > 0 ? a.rank + 0.5 : a.rank;
      const rb = b.tier > 0 ? b.rank + 0.5 : b.rank;
      return ra !== rb ? ra - rb : a.mult - b.mult;
    });
  },
};
