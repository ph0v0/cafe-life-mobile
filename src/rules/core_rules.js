// 1:1 faithful port of trial.luau, story_rules.luau, life.luau, condition.luau,
// housing.luau, tv.luau, restroom.luau, arcade_rules.luau, and rules.luau
import { tr, clamp } from './i18n_strings.js';

// ─── Trial (trial.luau) ────────────────────────────────────────────────────
// Unlocked full mode by default (Trial.on = false), toggleable in Settings!
export const Trial = {
  on: false,
  SHOP: 'milky',
  CASTS: { clara: true, emma: true, sophia: true },
  DAYS: 3,
  DISTRICT: 1,
  set(on) {
    this.on = !!on;
  },
  shop_open(id, shop) {
    if (!shop || !shop.available) return false;
    return !this.on || shop.kind !== 'cafe' || id === this.SHOP;
  },
  cast_open(id, cast) {
    if (!cast || cast.available === false) return false;
    return !this.on || this.CASTS[id] === true;
  },
  state_open(state) {
    return !this.on || !state || state.kind === 'clothed';
  },
  over(s) {
    return this.on && (s.day || 1) > this.DAYS;
  },
};

// ─── StoryRules (story_rules.luau) ─────────────────────────────────────────
export const StoryRules = {
  DEADLINE: 100,
  REWIND: 50,
  PROLOGUE_CAST: 'kirara',
  REMINDERS: { 99: 'reminder_99', 50: 'reminder_50', 10: 'reminder_10', 1: 'reminder_1' },
  RIVAL_DAY: 15,
  DREAM_ITEM: 'dream_incense',

  story(s) {
    if (!s.story || typeof s.story !== 'object') {
      s.story = { prologue: false, seen: [], day_shift: 0, bad_ends: 0, won_day: 0 };
    }
    if (!Array.isArray(s.story.seen)) s.story.seen = [];
    return s.story;
  },
  day(s) {
    return (s.day || 1) - (this.story(s).day_shift || 0);
  },
  seen(s, id) {
    return this.story(s).seen.includes(id);
  },
  mark(s, id) {
    if (!this.seen(s, id)) this.story(s).seen.push(id);
  },
  unmark(s, id) {
    const seen = this.story(s).seen;
    for (let i = seen.length - 1; i >= 0; i--) {
      if (seen[i] === id) seen.splice(i, 1);
    }
  },
  dream_pending(s) {
    return this.seen(s, 'last_day_dream_pending');
  },
  begin_dream(s) {
    this.mark(s, 'last_day_dream_pending');
  },
  finish_dream(s) {
    if (!this.dream_pending(s)) return false;
    this.unmark(s, 'last_day_dream_pending');
    this.mark(s, 'last_day_dream');
    return true;
  },
  won(s) {
    const st = this.story(s);
    if (st.won_day > 0) return true;
    for (const r of s.records || []) {
      if (Rules.has_flag(r, 'proposed')) {
        st.won_day = Math.max(1, this.day(s));
        return true;
      }
    }
    return false;
  },
  running(s) {
    return this.story(s).prologue && !this.won(s);
  },
  days_left(s) {
    return Math.max(0, this.DEADLINE + 1 - this.day(s));
  },
  deadline_passed(s) {
    return this.running(s) && this.day(s) > this.DEADLINE;
  },
  rewind(s) {
    const st = this.story(s);
    st.bad_ends = (st.bad_ends || 0) + 1;
    st.day_shift = (s.day || 1) - (this.DEADLINE + 1 - this.REWIND);
    for (const [leftStr, id] of Object.entries(this.REMINDERS)) {
      const left = Number(leftStr);
      if (left < this.REWIND) this.unmark(s, id);
      else if (left === this.REWIND) this.mark(s, id);
    }
  },
  reminder(s) {
    if (!this.running(s)) return null;
    const id = this.REMINDERS[this.days_left(s)];
    if (id && !this.seen(s, id)) return id;
    return null;
  },
  rival_due(s, character_id) {
    if (!this.running(s) || this.seen(s, 'rival')) return false;
    if (this.seen(s, 'debug_rival')) return true;
    const rel = Rules.character(s, character_id).relationship_id;
    return rel === 'special' || (rel === 'friendly' && this.day(s) >= this.RIVAL_DAY);
  },
  rival_done(s) {
    this.mark(s, 'rival');
    this.unmark(s, 'debug_rival');
  },
  reunion_due(s, character_id) {
    return character_id === this.PROLOGUE_CAST && this.story(s).prologue && !this.seen(s, 'reunion_kirara');
  },
  cpart_due(s) {
    return this.story(s).prologue && !this.seen(s, 'cpart');
  },
  finish_prologue(s, master, affection) {
    const st = this.story(s);
    if (st.prologue) return;
    st.prologue = true;
    const r = Rules.character(s, this.PROLOGUE_CAST);
    if ((r.visits || 0) === 0) r.visits = 1;
    Rules.grant_flag(r, 'her_name_known');
    Rules.grant_flag(r, 'name_known');
    r.revealed = r.revealed || [];
    if (!r.revealed.includes('name')) r.revealed.push('name');
    r.affection = (r.affection || 0) + Math.max(0, affection || 0);
    r.her_turns_seen = r.her_turns_seen || [];
    for (const [id, turn] of Object.entries(master.HerTurns || {})) {
      if (turn.character_id === this.PROLOGUE_CAST && turn.trigger === 'first_visit' && !r.her_turns_seen.includes(id)) {
        r.her_turns_seen.push(id);
      }
    }
  },
};

// ─── Life (life.luau) ──────────────────────────────────────────────────────
export const Life = {
  value(master, id, fallback) {
    const row = master && master.Balance && master.Balance[id];
    return row && typeof row.value === 'number' ? row.value : fallback;
  },
  now(s) {
    return (s.day - 1) * 1440 + s.minute;
  },
  ensure(s) {
    if (s.hunger == null) s.hunger = 80;
    if (s.spirit == null) s.spirit = 85;
    s.buffs = s.buffs || [];
    s.district_id = s.district_id || 'oldtown';
    s.district_unlocked = s.district_unlocked || 1;
    s.extensions = s.extensions != null ? s.extensions : s.extended ? 1 : 0;
  },
  change(s, hunger, spirit) {
    this.ensure(s);
    const a = s.hunger;
    const b = s.spirit;
    s.hunger = clamp(a + hunger, 0, 100);
    s.spirit = clamp(b + spirit, 0, 100);
    return [s.hunger - a, s.spirit - b];
  },
  buff(s, id) {
    const now = this.now(s);
    for (const b of s.buffs || []) {
      if (b.id === id && (b.expires_at === 0 || b.expires_at > now) && b.charges > 0) return true;
    }
    return false;
  },
  expire(s) {
    this.ensure(s);
    const now = this.now(s);
    for (let i = s.buffs.length - 1; i >= 0; i--) {
      const b = s.buffs[i];
      if (b.charges <= 0 || (b.expires_at > 0 && b.expires_at <= now)) s.buffs.splice(i, 1);
    }
  },
  add_buff(s, id, minutes) {
    this.ensure(s);
    const expiry = minutes > 0 ? this.now(s) + minutes : 0;
    for (const b of s.buffs) {
      if (b.id === id) {
        b.expires_at = expiry;
        b.charges = 1;
        return;
      }
    }
    s.buffs.push({ id, expires_at: expiry, charges: 1 });
  },
  conversation_bonus(s) {
    return (this.buff(s, 'conversation') ? 8 : 0) + (this.buff(s, 'perfume') ? 6 : 0) - (this.buff(s, 'tobacco_smell') ? 5 : 0);
  },
  arousal_gain(s, gain) {
    return gain > 0 && this.buff(s, 'alluring_perfume') ? gain * 1.4 : gain;
  },
  smoke(s) {
    this.expire(s);
    const smelly = this.buff(s, 'smoked_recently_2') || this.buff(s, 'tobacco_smell');
    if (smelly) this.add_buff(s, 'tobacco_smell', 180);
    if (this.buff(s, 'smoked_recently_1')) this.add_buff(s, 'smoked_recently_2', 0);
    this.add_buff(s, 'smoked_recently_1', 0);
    return smelly;
  },
  spirit_penalty(s) {
    return Math.floor(Math.max(0, 80 - (s.spirit != null ? s.spirit : 85)) * 0.65);
  },
  cost_reason(s, hunger, master) {
    if ((s.hunger != null ? s.hunger : 80) < hunger) return tr(master).err_hungry;
    return null;
  },
  in_h(s, master) {
    if (!s.visit_active) return false;
    if ((s.visit_flags || []).includes('visit:endless')) return true;
    const st = master.States && master.States[s.visit_state_id || ''];
    return st != null && st.kind === 'sex';
  },
  action_reason(s, master) {
    if (this.in_h(s, master)) return null;
    return this.cost_reason(s, this.value(master, 'action_hunger', 2), master);
  },
  spend_action(s, master) {
    this.change(s, -this.value(master, 'action_hunger', 2), -this.value(master, 'action_spirit', 2));
    this.expire(s);
  },
  effect(item, master) {
    const isJa = master && master.lang === 'ja';
    if (item.id === StoryRules.DREAM_ITEM) {
      return isJa ? '自宅で夢を見る・実績「崖っぷち」を取得' : '在家中做梦 · 解锁成就「悬崖边缘」';
    }
    const parts = [];
    const add = (name, val) => {
      if (val) parts.push(`${name}${val > 0 ? '+' : ''}${val}`);
    };
    const t = tr(master);
    add(t.hunger_short, item.hunger || 0);
    add(t.spirit_short, item.spirit || 0);
    if (item.buff_id === 'conversation') parts.push(isJa ? '会話成功率 +8%・5時間' : '聊天成功率 +8% · 5小时');
    else if (item.buff_id === 'focus') parts.push(isJa ? 'こする力 +10%・5時間' : '擦洗力 +10% · 5小时');
    else if (item.buff_id === 'perfume') parts.push(isJa ? '会話成功率 +6%・5時間' : '聊天成功率 +6% · 5小时');
    else if (item.buff_id === 'alluring_perfume') parts.push(isJa ? 'ドキドキ・ムラムラ上昇量 1.4倍・3時間' : '心动·躁动提升 1.4倍 · 3小时');
    else if (item.buff_id === 'sleep') parts.push(isJa ? '次の睡眠で精神 +20' : '下次睡眠精神 +20');
    else if (item.buff_id === 'endurance') parts.push(isJa ? 'H の射精感の上がり方 半分・5時間' : 'H时射精感增速减半 · 5小时');
    if (item.kind === 'tool') parts.push(isJa ? '指定した相手との関係を初期化' : '重置与指定角色的关系');
    if (item.tag === 'aphrodisiac') parts.push(isJa ? '贈って成功するとドキドキ・ムラムラ +50 / 成功率 20〜60%' : '赠送成功心动·躁动 +50 / 成功率 20~60%');
    return parts.join(' / ');
  },
  use_reason(s, item, place, master) {
    const t = tr(master);
    const inLounge = Boolean(s.visit_active) || place === 'lounge';
    if (!inLounge && place !== 'home' && place !== 'city') return t.err_use_place;
    if (!item || (item.kind !== 'food' && item.kind !== 'consumable')) return t.err_use_gift;
    if (place === 'city' && !inLounge && !item.usable_in_city) {
      return item.kind === 'food' ? t.err_use_food_home : t.err_use_item_home;
    }
    let quantity = 0;
    for (const b of s.bag || []) if (b.item_id === item.id) quantity = b.quantity;
    if (quantity <= 0) return t.err_no_item;
    if (item.id === StoryRules.DREAM_ITEM) {
      if (inLounge) return t.err_use_item_home;
      if (s.sleep_pending) return t.err_dream_sleep;
      if (StoryRules.dream_pending(s)) return t.err_dream_pending;
      return null;
    }
    if (!inLounge && s.minute + (item.use_minutes || 10) > 1440) return t.err_too_late_use;
    if (
      (item.hunger || 0) >= 0 &&
      (item.spirit || 0) >= 0 &&
      !(item.buff_id || '') &&
      ((item.hunger || 0) === 0 || s.hunger >= 100) &&
      ((item.spirit || 0) === 0 || s.spirit >= 100)
    ) {
      return t.err_full_already;
    }
    return null;
  },
  use(s, master, id, place) {
    this.ensure(s);
    const item = master.Items[id];
    const inLounge = Boolean(s.visit_active) || place === 'lounge';
    const why = this.use_reason(s, item, place, master);
    if (why) return { error: why };
    for (const b of s.bag) {
      if (b.item_id === id) {
        b.quantity -= 1;
        break;
      }
    }
    if (id === StoryRules.DREAM_ITEM) {
      StoryRules.begin_dream(s);
      return { item, dream: true, hunger: 0, spirit: 0 };
    }
    if (!inLounge) {
      s.minute += item.use_minutes || 10;
    }
    const [hunger, spirit] = this.change(s, item.hunger || 0, item.spirit || 0);
    if (item.buff_id) this.add_buff(s, item.buff_id, item.buff_minutes || 300);
    const smelly = id === 'cigarettes' && this.smoke(s);
    this.expire(s);
    return { item, hunger, spirit, smelly };
  },
  home(s, master) {
    const homes = master.Homes || {};
    return homes[s.home_id || 'tatami'] || homes.tatami;
  },
  sleep_spirit(s, master) {
    const home = this.home(s, master);
    return this.value(master, 'sleep_spirit', 35) + (home ? home.sleep_spirit || 0 : 0);
  },
  sleep(s, master) {
    const extra = this.buff(s, 'sleep') ? 20 : 0;
    for (let i = (s.buffs || []).length - 1; i >= 0; i--) {
      const id = s.buffs[i].id;
      if (id === 'sleep' || id === 'smoked_recently_1' || id === 'smoked_recently_2') s.buffs.splice(i, 1);
    }
    this.change(s, -this.value(master, 'sleep_hunger', 8), this.sleep_spirit(s, master) + extra);
  },
  unlock_hint(district, master) {
    return Trial.on && district.rank > Trial.DISTRICT ? tr(master).err_shop_trial : district.unlock_hint;
  },
  unlock(s) {
    this.ensure(s);
    let visits = 0;
    let affection = 0;
    for (const r of s.records || []) {
      visits += r.visits || 0;
      affection = Math.max(affection, r.affection || 0);
    }
    let rank = 1;
    if (s.day >= 4 || affection >= 70 || (s.work_rank || 1) >= 3) rank = 2;
    if ((s.day >= 10 && visits >= 6) || affection >= 200 || (s.work_rank || 1) >= 6) rank = 3;
    if (Trial.on) rank = Math.min(rank, Trial.DISTRICT);
    s.district_unlocked = Math.max(s.district_unlocked || 1, rank);
    return s.district_unlocked;
  },
  district(s, master) {
    return master.Districts[s.district_id || 'oldtown'] || master.Districts.oldtown;
  },
  home_district(s, master) {
    const home = this.home(s, master);
    const id = home && home.district_id ? home.district_id : 'oldtown';
    const d = master.Districts[id];
    if (!d) return 'oldtown';
    const unlocked = this.unlock(s);
    if (d.rank <= unlocked) return id;
    let best = 'oldtown';
    let rank = 0;
    for (const other of Object.values(master.Districts)) {
      if (other.rank <= unlocked && other.rank > rank) {
        best = other.id;
        rank = other.rank;
      }
    }
    return best;
  },
  travel_cost(s, master, id) {
    const dest = master.Districts[id];
    const distance = dest ? Math.abs(dest.rank - this.district(s, master).rank) : 0;
    const home = this.home(s, master);
    if (home && home.subway) return [0, 15 * distance];
    return [distance * this.value(master, 'travel_hunger', 8), 30 * distance];
  },
  travel_reason(s, master, id) {
    const t = tr(master);
    const dest = master.Districts[id];
    if (!dest) return t.err_travel_dest;
    if (s.visit_active) return t.err_travel_visit;
    if (dest.rank > this.unlock(s)) return this.unlock_hint(dest, master);
    if (dest.id === this.district(s, master).id) return t.err_travel_here;
    const [hunger, minutes] = this.travel_cost(s, master, id);
    if (s.minute + minutes > 1440) return t.err_travel_late;
    return hunger > 0 ? this.cost_reason(s, hunger, master) : null;
  },
  travel(s, master, id) {
    const why = this.travel_reason(s, master, id);
    if (why) return why;
    const [hunger, minutes] = this.travel_cost(s, master, id);
    this.change(s, -hunger, 0);
    s.minute += minutes;
    s.district_id = id;
    this.expire(s);
    return null;
  },
  background(s, master) {
    const minute = s.minute % 1440;
    const period = minute >= 1020 && minute < 1200 ? 'evening' : minute >= 1200 || minute < 300 ? 'night' : 'day';
    return this.district(s, master)[period];
  },
  repetition(s, id) {
    let count = 0;
    for (const v of s.visit_action_history || []) if (v === id) count += 1;
    return count;
  },
};

// ─── Condition (condition.luau) ────────────────────────────────────────────
export const Condition = {
  describe(s, master, id) {
    const t = tr(master);
    const v = clamp(s[id] != null ? s[id] : id === 'hunger' ? 80 : 85, 0, 100);
    if (id === 'spirit') {
      const penalty = Life.spirit_penalty(s);
      const label =
        v >= 80
          ? t.spirit_labels[0]
          : v >= 60
            ? t.spirit_labels[1]
            : v >= 40
              ? t.spirit_labels[2]
              : v >= 20
                ? t.spirit_labels[3]
                : t.spirit_labels[4];
      return {
        value: v,
        level: v < 20 ? 3 : v < 40 ? 2 : v < 80 ? 1 : 0,
        label,
        hint: penalty === 0 ? t.spirit_good : t.spirit_pen(penalty),
        threshold: 80,
      };
    }
    const action = Life.value(master, 'action_hunger', 2);
    const entry = Life.value(master, 'entry_hunger', 10) + action;
    const work = Life.value(master, 'work_hunger', 25);
    const h = Life.in_h(s, master);
    const gate = h ? 0 : s.visit_active ? action : entry;
    const label =
      v < action
        ? t.hunger_labels[0]
        : v < entry
          ? t.hunger_labels[1]
          : v < work
            ? t.hunger_labels[2]
            : v < 50
              ? t.hunger_labels[3]
              : v < 80
                ? t.hunger_labels[4]
                : t.hunger_labels[5];
    let hint;
    if (h && v < action) hint = t.hunger_h;
    else if (s.visit_active) {
      hint = v < action ? t.hunger_visit_empty : t.hunger_visit_left(Math.floor(v / Math.max(1, action)));
    } else if (v < entry) hint = t.hunger_no_entry;
    else if (v < work) hint = t.hunger_work_half;
    else hint = t.hunger_entry_left(Math.floor((v - Life.value(master, 'entry_hunger', 10)) / Math.max(1, action)));
    return {
      value: v,
      label,
      hint,
      threshold: gate,
      fed: work,
      level: v < gate ? 3 : v < work ? 2 : v < 50 ? 1 : 0,
    };
  },
};

// ─── Housing (housing.luau) ────────────────────────────────────────────────
export const Housing = {
  current(s, master) {
    return master.Homes[s.home_id || 'tatami'] || master.Homes.tatami;
  },
  owned(s, id) {
    return id === 'tatami' || s.home_id === id || (s.owned_homes || []).includes(id);
  },
  list(master) {
    return Object.values(master.Homes || {}).sort((a, b) => a.rank - b.rank);
  },
  price(s, home) {
    return this.owned(s, home.id) ? 0 : home.price;
  },
  reason(s, master, id) {
    const t = tr(master);
    const home = master.Homes[id];
    if (!home) return t.err_home_not_found;
    if (s.visit_active) return t.err_travel_visit;
    const closed = Rules.shop_status(s, master, home.shop_id);
    if (closed) return closed;
    if (this.current(s, master).id === id) return t.err_home_current;
    if (s.money < this.price(s, home)) return t.err_home_money;
    return null;
  },
  move(s, master, id) {
    const reason = this.reason(s, master, id);
    if (reason) return [false, reason];
    const home = master.Homes[id];
    const price = this.price(s, home);
    s.money -= price;
    s.owned_homes = s.owned_homes || ['tatami'];
    if (!s.owned_homes.includes(id)) s.owned_homes.push(id);
    s.home_id = id;
    s.minute += 60;
    return [true, null];
  },
};

// ─── TV (tv.luau) ──────────────────────────────────────────────────────────
export const TV = {
  ITEM: 'wagyu_box',
  FIRST_DAY: 5,
  data(s) {
    if (!s.tv || typeof s.tv !== 'object') s.tv = { next_day: this.FIRST_DAY, watched: 0 };
    return s.tv;
  },
  on(s) {
    if (Trial.on) return false;
    const d = this.data(s);
    return (d.watched || 0) === 0 && (s.day || 1) >= (d.next_day || this.FIRST_DAY);
  },
  reward(s, master) {
    const rank = clamp(s.work_rank || 1, 1, 12);
    const key = `r${String(rank).padStart(2, '0')}`;
    const row = master.WorkRanks && master.WorkRanks[key];
    return row ? row.tv_reward || 0 : 100000;
  },
  claim(s, master) {
    if (!this.on(s)) return null;
    const money = this.reward(s, master);
    s.money += money;
    if (master.Items && master.Items[this.ITEM]) Rules.inventory(s, this.ITEM, 1);
    this.data(s).watched += 1;
    return { money, item: this.ITEM, rank: s.work_rank || 1 };
  },
};

// ─── Restroom (restroom.luau) ──────────────────────────────────────────────
const REST_PREFIX = 'visit:restroom:';
const REST_PHASES = ['leaving', 'choice', 'waiting', 'peeking', 'viewing', 'caught', 'returning'];

export const Restroom = {
  has(s, key) {
    return (s.visit_flags || []).includes(REST_PREFIX + key);
  },
  put(s, key) {
    s.visit_flags = s.visit_flags || [];
    if (!this.has(s, key)) s.visit_flags.push(REST_PREFIX + key);
  },
  phase(s) {
    if (!s || !s.visit_active) return '';
    for (const p of REST_PHASES) if (this.has(s, p)) return p;
    return '';
  },
  scene(s, master) {
    return s && master.PhoneScenes && master.PhoneScenes[s.visit_character];
  },
  enabled(s, master) {
    return this.scene(s, master) != null;
  },
  set_phase(s, phase) {
    if (this.phase(s) === phase) return;
    s.visit_flags = (s.visit_flags || []).filter((f) => {
      if (!f.startsWith(REST_PREFIX)) return true;
      const k = f.slice(REST_PREFIX.length);
      return !REST_PHASES.includes(k);
    });
    if (phase !== '') this.put(s, phase);
    s.hand_epoch = (s.hand_epoch || 0) + 1;
  },
  finish(s) {
    s.visit_flags = (s.visit_flags || []).filter((f) => !f.startsWith(REST_PREFIX));
    s.hand_epoch = (s.hand_epoch || 0) + 1;
  },
  choosing(s) {
    const p = this.phase(s);
    return p === 'choice' || p === 'waiting';
  },
  forgotten(s) {
    return this.has(s, 'forgotten');
  },
  hand_cards(s, master) {
    if (this.phase(s) === '') return null;
    const cards = [];
    if (this.phase(s) === 'choice' && master.Cards.phone_peek) cards.push(master.Cards.phone_peek);
    if (this.choosing(s) && master.Cards.phone_wait) cards.push(master.Cards.phone_wait);
    return cards;
  },
  play_reason(s, master, id) {
    for (const card of this.hand_cards(s, master) || []) if (card && card.id === id) return null;
    return tr(master).err_not_for_cast;
  },
  begin(s, master, roll) {
    if (!s.visit_active || !this.enabled(s, master) || this.phase(s) !== '') return false;
    this.finish(s);
    this.set_phase(s, 'leaving');
    if (roll < 0.5) this.put(s, 'forgotten');
    return true;
  },
  depart(s) {
    if (this.phase(s) === 'leaving') this.set_phase(s, this.has(s, 'forgotten') ? 'choice' : 'waiting');
  },
  play(s, master, card, roll) {
    const reason = this.play_reason(s, master, card.id);
    if (reason) return { error: reason };
    if (card.system_action === 'phone_peek') {
      const success = roll < 0.5;
      if (success) this.put(s, 'peek_success');
      this.set_phase(s, 'peeking');
    } else {
      this.set_phase(s, 'returning');
    }
    return { card, restroom: true, chance: card.base_chance };
  },
  reveal(s) {
    if (this.phase(s) === 'peeking') this.set_phase(s, this.has(s, 'peek_success') ? 'viewing' : 'caught');
  },
  wait(s) {
    const p = this.phase(s);
    if (p !== 'choice' && p !== 'waiting' && p !== 'viewing') return false;
    this.set_phase(s, 'returning');
    return true;
  },
};

// ─── ArcadeRules (arcade_rules.luau) ───────────────────────────────────────
export const ArcadeRules = {
  ACTION: 'arcade',
  TURNS: 3,
  reason(s, master) {
    const action = master.Actions[this.ACTION];
    if (!action) return tr(master).err_not_on_menu;
    return Rules.action_reason(s, master, action);
  },
  pay(s, master) {
    const cost = master.Actions[this.ACTION].cost;
    s.money -= cost;
    s.visit_spent += cost;
  },
  gain(s, master, summary) {
    let g = 3 + (summary.hearts || 0) * 0.12 + (summary.all_clear ? 4 : 0);
    g = clamp(g, 3, 24);
    if ((s.visit_action_history || []).includes(this.ACTION)) {
      g *= Life.value(master, 'repeat_affection_decay', 0.5);
    }
    return Math.floor(g + 0.5);
  },
  record(s) {
    if (!s.arcade) s.arcade = { hi: 0, best_stage: 1, plays: 0, clears: 0 };
    return s.arcade;
  },
  finish(s, master, summary) {
    const record = Rules.character(s, s.visit_character);
    const gain = Rules.affection_gain(master, record, this.gain(s, master, summary));
    record.affection += gain;
    const turns = Math.min(s.turns, this.TURNS);
    s.turns -= turns;
    s.minute += turns * Life.value(master, 'action_minutes', 10);
    for (let i = 0; i < turns; i++) Life.spend_action(s, master);
    s.visit_actions += 1;
    s.visit_successes += 1;
    s.repeat_count = s.last_action === this.ACTION ? (s.repeat_count || 0) + 1 : 0;
    s.last_action = this.ACTION;
    s.visit_action_history = s.visit_action_history || [];
    s.visit_action_history.push(this.ACTION);
    Rules.grant_flag(record, 'arcade_played');
    if (summary.all_clear) Rules.grant_flag(record, 'arcade_cleared');
    const rec = this.record(s);
    const best = Math.max(summary.score1 || 0, summary.score2 || 0);
    const new_hi = best > rec.hi;
    rec.hi = Math.max(rec.hi, best);
    rec.best_stage = Math.max(rec.best_stage, Math.min(3, summary.stage || 1));
    rec.plays += 1;
    if (summary.all_clear) rec.clears += 1;
    return { gain, new_hi, turns };
  },
};

// ─── Rules (rules.luau) ────────────────────────────────────────────────────
let LineRef = null;

function sort_rows(rows, keyFn) {
  return [...rows].sort((a, b) => {
    const ka = keyFn(a);
    const kb = keyFn(b);
    if (ka !== kb) return ka < kb ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

function line_rows(tableRows, characterId, field, subject, outcome) {
  const rows = [];
  for (const row of Object.values(tableRows || {})) {
    if (row.character_id === characterId && row[field] === subject && (outcome == null || row.outcome === outcome)) {
      rows.push(row);
    }
  }
  return rows;
}

function stage_rows(master, record, rows) {
  const current = Rules.relationship(master, record).order;
  let best = null;
  let lowest = null;
  for (const row of rows) {
    const order = Rules.relationship_order(master, row.relationship_id);
    if (order <= current && (best === null || order > best)) best = order;
    if (lowest === null || order < lowest) lowest = order;
  }
  const chosen = best != null ? best : lowest;
  return rows.filter((r) => Rules.relationship_order(master, r.relationship_id) === chosen);
}

function group_variants(rows) {
  const byVar = new Map();
  for (const row of rows) {
    if (!byVar.has(row.variant)) byVar.set(row.variant, []);
    byVar.get(row.variant).push(row);
  }
  const nums = Array.from(byVar.keys()).sort((a, b) => a - b);
  return nums.map((n) => ({
    number: n,
    steps: sort_rows(byVar.get(n), (r) => r.step),
  }));
}

export const Rules = {
  life: Life,
  trial: Trial,
  AROUSAL: { doki_stage: 50, break_ecstasy: 100 },
  TALK_BOOKS: ['conversation_book', 'conversation_book_2', 'conversation_book_3', 'conversation_book_4'],
  H_BOOKS: ['h_book', 'h_book_2', 'h_book_3', 'h_book_4', 'h_book_5'],
  TURN_BOOKS: ['turn_book', 'turn_book_2', 'turn_book_3', 'turn_book_4', 'turn_book_5', 'turn_book_6', 'turn_book_7', 'turn_book_8'],

  use_line(line) {
    LineRef = line;
  },
  settle_line(record) {
    if (LineRef) LineRef.settle(record);
    else record.line_angry = 0;
  },
  clone(val) {
    return val == null ? val : JSON.parse(JSON.stringify(val));
  },
  has(list, id) {
    return Array.isArray(list) && list.includes(id);
  },

  arouse(record, delta) {
    let doki = record.excitement || 0;
    let mura = record.muramura || 0;
    const beforeDoki = doki;
    const beforeMura = mura;
    if (delta > 0) {
      const into = Math.min(100 - doki, delta);
      doki += into;
      if (doki >= 100) mura = Math.min(100, mura + (delta - into));
    } else if (delta < 0) {
      if (doki >= 100) mura = Math.max(0, mura + delta);
      else doki = Math.max(0, doki + delta);
    }
    record.excitement = clamp(doki, 0, 100);
    record.muramura = clamp(mura, 0, 100);
    return [record.excitement - beforeDoki, record.muramura - beforeMura];
  },
  arousal_stage(record) {
    const doki = record.excitement || 0;
    if (doki < 100) return doki >= this.AROUSAL.doki_stage ? 1 : 0;
    if (record.broken) return 4;
    if ((record.muramura || 0) < 100) return 2;
    return (record.ecstasy || 0) >= this.AROUSAL.break_ecstasy ? 4 : 3;
  },
  note_peak(s, record) {
    s.level_peak = Math.max(s.level_peak || 0, this.arousal_stage(record));
  },
  comfort_start(master, record) {
    return clamp(this.relationship(master, record).order * Life.value(master, 'comfort_start_step', 15), 0, 100);
  },
  add_comfort(s, delta) {
    const before = s.comfort || 0;
    s.comfort = clamp(before + delta, 0, 100);
    return s.comfort - before;
  },

  character(s, id) {
    s.records = s.records || [];
    for (const r of s.records) {
      if (r.character_id === id) {
        r.relationship_id = r.relationship_id || 'first';
        r.ecstasy = r.ecstasy ?? 0;
        r.muramura = r.muramura ?? 0;
        r.broken = r.broken ?? false;
        r.best_chain = r.best_chain || 0;
        r.best_orgasms = r.best_orgasms || 0;
        r.last_visit_day = r.last_visit_day || 0;
        r.contact_day = r.contact_day || 0;
        r.flags = r.flags || [];
        r.revealed = r.revealed || [];
        r.card_done = r.card_done || [];
        r.card_counts = r.card_counts || [];
        r.her_turns_seen = r.her_turns_seen || [];
        r.learned_topics = r.learned_topics || [];
        if (r.line_ready == null) r.line_ready = false;
        return r;
      }
    }
    const record = {
      character_id: id,
      affection: 0,
      excitement: 0,
      muramura: 0,
      bladder: 0,
      ecstasy: 0,
      broken: false,
      best_chain: 0,
      best_orgasms: 0,
      visits: 0,
      contact: false,
      gift_day: 0,
      learned_topics: [],
      cheki_count: 0,
      relationship_id: 'first',
      last_visit_day: 0,
      contact_day: 0,
      flags: [],
      revealed: [],
      card_done: [],
      card_counts: [],
      her_turns_seen: [],
      line_ready: false,
      line_flags_seen: [],
      line_once: [],
      line_recent: [],
      line_thread: '',
      line_round: 0,
      line_read_at: -1,
      line_chase: 0,
      line_angry: 0,
      line_visit_day: 0,
      line_jealous_day: 0,
      line_jealous_by: '',
      line_morning_day: 0,
      line_night_day: 0,
      line_love_day: 0,
      line_photo_day: 0,
      line_count_day: 0,
      line_count: 0,
      line_affection_day: 0,
      line_affection: 0,
      line_fresh_day: 0,
      line_fresh: [],
    };
    s.records.push(record);
    return record;
  },

  quantity(s, id) {
    for (const item of s.bag || []) if (item.item_id === id) return item.quantity;
    return 0;
  },
  inventory(s, id, delta) {
    s.bag = s.bag || [];
    for (const item of s.bag) {
      if (item.item_id === id) {
        item.quantity = Math.max(0, item.quantity + delta);
        return;
      }
    }
    s.bag.push({ item_id: id, quantity: Math.max(0, delta) });
  },

  relationship(master, value) {
    if (value && typeof value === 'object' && value.relationship_id && master.Relationships[value.relationship_id]) {
      return master.Relationships[value.relationship_id];
    }
    const affection = value && typeof value === 'object' ? value.affection || 0 : Number(value || 0);
    let best = master.Relationships.first;
    for (const row of Object.values(master.Relationships)) {
      if (row.threshold <= affection && row.threshold >= best.threshold) best = row;
    }
    return best;
  },
  relationship_order(master, id) {
    const row = master.Relationships[id];
    return row ? row.order : 0;
  },
  flag(s, id) {
    return this.has(s.visit_flags || [], id);
  },
  has_flag(record, flag) {
    return this.has(record.flags || [], flag);
  },
  grant_flag(record, flag) {
    record.flags = record.flags || [];
    if (record.flags.includes(flag)) return false;
    record.flags.push(flag);
    return true;
  },
  next_relationship(master, record) {
    const current = this.relationship(master, record);
    for (const row of Object.values(master.Relationships)) {
      if (row.order === current.order + 1) return row;
    }
    return null;
  },
  missing_gate(master, record, row) {
    for (const flag of row.required_flags || []) {
      if (!this.has_flag(record, flag)) return flag;
    }
    return null;
  },
  affection_gain(master, record, requested) {
    const nextRow = this.next_relationship(master, record);
    const cap = nextRow ? nextRow.threshold : Life.value(master, 'max_affection', 9999);
    return Math.max(0, Math.min(requested, cap - (record.affection || 0)));
  },
  bond_progress(master, record, affection) {
    const current = this.relationship(master, record);
    const nextRow = this.next_relationship(master, record);
    const span = (nextRow ? nextRow.threshold : Life.value(master, 'max_affection', 9999)) - current.threshold;
    const val = clamp((affection != null ? affection : record.affection) - current.threshold, 0, span);
    return [val, span, (val / Math.max(1, span)) * 7];
  },

  reaction_kind(master, record, appeal, lewd, roll) {
    const v = (k, d) => Life.value(master, k, d);
    if (lewd) return roll < v('reaction_lewd_blush', 0.85) ? 'blush' : 'chuckle';
    const cast = master.Characters[record.character_id];
    const threshold =
      (cast && cast.laugh_threshold != null ? cast.laugh_threshold : v('reaction_laugh_threshold', 3)) -
      this.relationship(master, record).order * v('reaction_laugh_stage_step', 0.5);
    let laugh = 0;
    if (appeal >= threshold) {
      laugh = Math.min(v('reaction_laugh_max', 0.9), v('reaction_laugh_base', 0.5) + (appeal - threshold) * v('reaction_laugh_step', 0.15));
    }
    if (roll < laugh) return 'smile';
    return (roll - laugh) / Math.max(1e-6, 1 - laugh) < v('reaction_chuckle_share', 0.7) ? 'chuckle' : 'blush';
  },

  promotion(master, record) {
    const nextRow = this.next_relationship(master, record);
    if (!nextRow || record.affection < nextRow.threshold) return [null, null];
    if (this.missing_gate(master, record, nextRow)) return [null, nextRow];
    return [nextRow, null];
  },
  next_goal(master, record) {
    const t = tr(master);
    const nextRow = this.next_relationship(master, record);
    if (!nextRow) return t.next_goal_max;
    if (record.affection < nextRow.threshold) {
      return t.next_goal_pts(nextRow.label, Math.max(0, nextRow.threshold - record.affection));
    }
    if (this.missing_gate(master, record, nextRow)) return nextRow.gate_hint;
    return t.next_goal_sleep;
  },

  profile_known(record, profile) {
    return this.has(record.revealed || [], profile.key) || this.has(record.revealed || [], profile.id);
  },
  profile_row(master, characterId, key) {
    return (master.Profiles || {})[`${characterId}_${key}`];
  },
  profile_count(master, record) {
    let known = 0;
    let total = 0;
    for (const row of Object.values(master.Profiles || {})) {
      if (row.character_id === record.character_id) {
        total += 1;
        if (this.profile_known(record, row)) known += 1;
      }
    }
    return [known, total];
  },
  profile_snapshot(master, record) {
    const known = [];
    for (const row of Object.values(master.Profiles || {})) {
      if (row.character_id === record.character_id && this.profile_known(record, row)) known.push(row.id);
    }
    return known;
  },
  profile_discoveries(master, record, before) {
    const labels = [];
    for (const id of this.profile_snapshot(master, record)) {
      if (!this.has(before, id) && master.Profiles[id]) labels.push(master.Profiles[id].label);
    }
    return labels.sort();
  },
  rescue_closed_profiles(master, record) {
    const order = this.relationship(master, record).order;
    const source = {};
    const open = {};
    const collect = (row) => {
      let high = row.max_relationship_id ? master.Relationships[row.max_relationship_id] : null;
      const turn = row.her_turn_id ? (master.HerTurns || {})[row.her_turn_id] : null;
      const turnHigh = turn && turn.max_relationship_id ? master.Relationships[turn.max_relationship_id] : null;
      if (turnHigh && (!high || turnHigh.order < high.order)) high = turnHigh;
      for (const key of row.reveal_profile_ids || []) {
        source[key] = true;
        if (!high || high.order >= order) open[key] = true;
      }
    };
    for (const card of Object.values(master.Cards || {})) {
      if (!card.character_ids || card.character_ids.length === 0 || card.character_ids.includes(record.character_id)) collect(card);
    }
    for (const turn of Object.values(master.HerTurns || {})) {
      if (turn.character_id === record.character_id) collect(turn);
    }
    record.revealed = record.revealed || [];
    let count = 0;
    for (const profile of Object.values(master.Profiles || {})) {
      if (profile.character_id === record.character_id && source[profile.key] && !open[profile.key] && !this.profile_known(record, profile)) {
        record.revealed.push(profile.key);
        count += 1;
      }
    }
    return count;
  },

  milestones(master, record) {
    return Object.values(master.Milestones || {})
      .sort((a, b) => a.order - b.order)
      .map((row) => ({ row, done: this.has_flag(record, row.flag) }));
  },

  action_gain(s, master, action) {
    let reps = 0;
    for (const id of s.visit_action_history || []) if (id === action.id) reps += 1;
    const scale = Math.max(0.125, Math.pow(Life.value(master, 'repeat_affection_decay', 0.5), reps));
    const gain = Math.floor((action.affection_gain || 0) * scale);
    return [this.affection_gain(master, this.character(s, s.visit_character), gain), gain];
  },

  shop_status(s, master, shopId) {
    const t = tr(master);
    const shop = master.Shops[shopId];
    if (!shop || !shop.available) return t.err_shop_prep;
    if (!Trial.shop_open(shopId, shop)) return t.err_shop_trial;
    if (master.Districts && shop.district_id) {
      const district = master.Districts[shop.district_id];
      if (district && district.rank > Life.unlock(s)) return Life.unlock_hint(district, master);
    }
    if (this.has(shop.closed_days, (s.day - 1) % 7)) return t.err_shop_closed_day;
    if (shop.open_minute <= 0 && shop.close_minute >= 1440) return null;
    if (s.minute < shop.open_minute) {
      const hh = String(Math.floor(shop.open_minute / 60)).padStart(2, '0');
      const mm = String(shop.open_minute % 60).padStart(2, '0');
      return t.err_shop_open_at(hh, mm);
    }
    if (s.minute >= shop.close_minute) return t.err_shop_closed_now;
    return null;
  },

  cast_ids(master, shopId) {
    const ids = [];
    for (const [id, cast] of Object.entries(master.Characters || {})) {
      if (Trial.cast_open(id, cast) && (shopId == null || cast.shop_id === shopId)) ids.push(id);
    }
    ids.sort((a, b) => {
      const oa = master.Characters[a].order || 0;
      const ob = master.Characters[b].order || 0;
      if (oa !== ob) return oa - ob;
      return a < b ? -1 : 1;
    });
    return ids;
  },

  focus_cast(s, master) {
    if (s.visit_active && s.visit_character && master.Characters[s.visit_character]) return s.visit_character;
    let best = null;
    let day = -1;
    for (const record of s.records || []) {
      if (Trial.cast_open(record.character_id, master.Characters[record.character_id]) && (record.last_visit_day || 0) > day) {
        best = record.character_id;
        day = record.last_visit_day || 0;
      }
    }
    return best || this.cast_ids(master)[0] || 'clara';
  },

  closed_label(master, id) {
    const t = tr(master);
    const cast = master.Characters[id];
    const names = ((cast && cast.closed_days) || []).map((d) => t.weekdays[d % 7]);
    return names.join('·');
  },
  cast_available(s, master, id) {
    const cast = master.Characters[id];
    return Trial.cast_open(id, cast) && !this.has(cast.closed_days, (s.day - 1) % 7);
  },
  cast_reason(s, master, id) {
    const t = tr(master);
    const cast = master.Characters[id];
    if (cast && cast.available === false) return t.err_cast_prep;
    if (cast && !Trial.cast_open(id, cast)) return t.err_cast_trial;
    if (!this.cast_available(s, master, id)) return t.err_cast_off;
    for (const r of s.records || []) {
      if (r.character_id === id && (r.last_visit_day || 0) === s.day) return t.err_cast_met_today;
    }
    return null;
  },

  visit_turns(s, master, cast, shop) {
    const room = Math.floor((shop.close_minute - s.minute) / Life.value(master, 'action_minutes', 10));
    return cast.turns + clamp(room - cast.turns, 0, this.books_read(s, this.TURN_BOOKS));
  },
  turn_total(s, master) {
    const cast = master.Characters[s.visit_character || ''];
    let base = cast ? cast.turns : 12;
    for (const flag of s.visit_flags || []) {
      const m = /^visit:turns_(\d+)$/.exec(flag);
      if (m) base = Number(m[1]);
    }
    return base + (s.extensions || 0) * Life.value(master, 'extension_turns', 4);
  },

  enter(s, master, shopId, nominate) {
    const t = tr(master);
    if (s.visit_active) return [false, t.err_already_in];
    const errText = this.shop_status(s, master, shopId);
    if (errText) return [false, errText];
    const hungry = Life.cost_reason(s, Life.value(master, 'entry_hunger', 10) + Life.value(master, 'action_hunger', 2), master);
    if (hungry) return [false, hungry];

    const candidates = Object.keys(master.Characters)
      .filter((cid) => master.Characters[cid].shop_id === shopId && !this.cast_reason(s, master, cid))
      .sort();
    if (candidates.length === 0) return [false, t.err_no_cast_today];

    const featured = this.cast_ids(master, shopId)[0];
    const id =
      typeof nominate === 'string'
        ? nominate
        : nominate
          ? featured
          : candidates[Math.floor(Math.random() * candidates.length)];
    if (!candidates.includes(id)) return [false, t.err_nominated_off];

    const shop = master.Shops[shopId];
    const cast = master.Characters[id];
    if (s.minute + cast.turns * Life.value(master, 'action_minutes', 10) > shop.close_minute) {
      return [false, t.err_near_closing];
    }
    const cost = shop.entry_fee + (nominate ? shop.nomination_fee : 0);
    if (s.money < cost) return [false, t.err_no_money_enter];

    const record = this.character(s, id);
    s.money -= cost;
    Life.change(s, -Life.value(master, 'entry_hunger', 10), -Life.value(master, 'entry_spirit', 3));
    s.visit_active = true;
    s.visit_character = id;
    s.visit_shop = shopId;
    s.turns = this.visit_turns(s, master, cast, shop);
    s.visit_start_affection = record.affection;
    s.visit_spent = cost;
    s.visit_actions = 0;
    s.visit_successes = 0;
    s.extended = false;
    s.extensions = 0;
    s.last_action = '';
    s.repeat_count = 0;
    s.visit_flags = [];
    s.scene_action_id = '';
    s.visit_closing = false;
    if (s.turns !== cast.turns) s.visit_flags.push(`visit:turns_${s.turns}`);
    s.visit_action_history = [];
    s.visit_state_id = 'idle';
    s.hand = [];
    s.topic_heat = [];
    s.card_cooldowns = [];
    s.card_recent = [];
    s.guaranteed = 0;
    s.gold_drawn = false;
    s.janken_pending = false;
    s.rerolls_used = 0;
    s.visit_cards_played = 0;
    s.level_peak = 0;
    s.climax_count = 0;
    s.h_ejac = 0;
    s.h_chain = 0;
    s.h_chain_best = 0;
    s.h_squirts = 0;
    s.h_finishes = [];
    record.broken = false;
    s.pending_her_turn_id = '';
    s.visit_her_turns = 0;
    s.visit_words = [];
    s.comfort = this.comfort_start(master, record);
    s.streak_key = '';
    s.streak_count = 0;
    if (this.book(s, 'comfort_start_book')) this.add_comfort(s, Life.value(master, 'book_start_comfort', 10));
    if (this.book(s, 'doki_start_book')) this.arouse(record, Life.value(master, 'book_start_doki', 10));

    const prev = record.last_visit_day || 0;
    s.visit_opening =
      record.visits === 0
        ? 'first_visit'
        : prev === s.day - 1
          ? 'greeting_consecutive'
          : s.day - prev >= 7
            ? 'greeting_long_absence'
            : 'greeting';
    record.visits += 1;
    record.last_visit_day = s.day;
    if (LineRef) LineRef.nominated(s, master, id, shopId);
    return [true, id];
  },

  rolled_chance(master, shown) {
    const v = (id, fb) => Life.value(master, id, fb);
    if (shown >= v('chance_luck_sure', 99)) return 100;
    if (shown <= 10) return Math.min(100, shown + v('chance_luck_low', 1));
    const ramp = v('chance_luck_ramp', 5);
    const k20 = v('chance_luck_20', 0.1);
    const k50 = v('chance_luck_50', 0.2);
    const k80 = v('chance_luck_80', 0.25);
    const k90 = v('chance_luck_90', 0.5);
    const pts = [
      [10, v('chance_luck_low', 1) / 90],
      [20, k20],
      [50 - ramp, k20],
      [50, k50],
      [80 - ramp, k50],
      [80, k80],
      [90 - ramp, k80],
      [90, k90],
    ];
    let share = k90;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if (shown <= b[0]) {
        share = a[1] + ((b[1] - a[1]) * (shown - a[0])) / (b[0] - a[0]);
        break;
      }
    }
    return Math.min(100, shown + (100 - shown) * share);
  },

  chance(s, master, action) {
    if (this.is_aphrodisiac(master, action)) {
      const r = this.character(s, s.visit_character);
      const special = master.Relationships.special.threshold;
      return Math.floor(20 + 40 * clamp(r.affection / special, 0, 1));
    }
    if (action.base_chance >= 100) return 100;
    const r = this.character(s, s.visit_character);
    const repeatPen = s.last_action === action.id ? Math.min(21, ((s.repeat_count || 0) + 1) * 7) : 0;
    const bonus = Math.min(14, r.affection * 0.035) + r.excitement * 0.035;
    return clamp(Math.floor(action.base_chance + bonus - repeatPen), 15, 99);
  },

  shop_menu(master, shopId) {
    const shop = master.Shops[shopId];
    const rows = [];
    for (const id of (shop && shop.menu_action_ids) || []) {
      const action = master.Actions[id];
      if (action && action.category === 'order') rows.push(action);
    }
    return rows;
  },
  on_menu(master, shopId, actionId) {
    const shop = master.Shops[shopId];
    return shop != null && this.has(shop.menu_action_ids, actionId);
  },
  action_applies(s, master, action) {
    if (action.character_id && action.character_id !== s.visit_character) return false;
    if (action.category === 'order' && !this.on_menu(master, s.visit_shop, action.id)) return false;
    return true;
  },

  gift_limit(s) {
    return 1 + (this.book(s, 'gift_book') ? 1 : 0);
  },
  gifts_given(s, master, record) {
    let count = 0;
    for (const id of s.visit_action_history || []) {
      const action = master.Actions[id];
      if (action && action.category === 'gift' && !this.is_ring(master, action)) count += 1;
    }
    if (count === 0 && record.gift_day === s.day) count = 1;
    return count;
  },
  is_ring(master, action) {
    const item = action.item_id ? master.Items[action.item_id] : null;
    return item != null && item.tag === 'ring';
  },
  is_aphrodisiac(master, action) {
    const item = action.item_id ? master.Items[action.item_id] : null;
    return item != null && item.tag === 'aphrodisiac';
  },
  action_arousal(s, action) {
    const scale = action.category === 'order' ? Math.max(0.125, Math.pow(0.5, Life.repetition(s, action.id))) : 1;
    return Life.arousal_gain(s, (action.excitement_gain || 0) * scale);
  },
  ring_reason(s, master, record, action) {
    const t = tr(master);
    if (this.has_flag(record, 'proposed')) return t.err_ring_done;
    const nextRow = this.next_relationship(master, record);
    if (!nextRow || !this.has(nextRow.required_flags || [], 'proposed')) return t.err_ring_need_special;
    if (record.affection < nextRow.threshold) return t.err_ring_need_full;
    if (this.quantity(s, action.item_id) <= 0) return t.err_ring_buy;
    return null;
  },
  action_reason(s, master, action) {
    const t = tr(master);
    if (s.pending_cheki_id) return t.err_take_cheki_first;
    if (s.janken_pending) return t.err_janken_first;
    if (!s.visit_active || s.turns <= 0 || s.visit_closing) return t.err_time_over;
    const hungry = Life.action_reason(s, master);
    if (hungry) return hungry;
    if (action.category === 'order' && !this.on_menu(master, s.visit_shop, action.id)) return t.err_not_on_menu;
    if (!this.action_applies(s, master, action)) return t.err_not_for_cast;
    const r = this.character(s, s.visit_character);
    if (action.once && this.has(r.learned_topics, action.id)) return t.err_already_talked;
    if (this.flag(s, 'visit:endless')) return t.err_endless_now;
    if (this.is_ring(master, action)) {
      const ring = this.ring_reason(s, master, r, action);
      if (ring) return ring;
    } else if (action.category === 'gift') {
      if (this.gifts_given(s, master, r) >= this.gift_limit(s)) return t.err_gift_limit;
      if (this.quantity(s, action.item_id) <= 0) return t.err_buy_gift_first;
    }
    if (s.money < action.cost) return t.err_no_money;
    return null;
  },

  cheki(master, characterId, roll) {
    const pool = Object.values(master.Chekis || {})
      .filter((p) => p.character_id === characterId && p.weight > 0)
      .sort((a, b) => (a.order !== b.order ? a.order - b.order : a.id < b.id ? -1 : 1));
    let total = 0;
    for (const p of pool) total += p.weight;
    if (total <= 0) return null;
    let at = clamp(roll, 0, 0.999999999) * total;
    for (const p of pool) {
      at -= p.weight;
      if (at < 0) return p;
    }
    return pool[pool.length - 1] || null;
  },
  cheki_scale(master, photo) {
    if (!photo) return 1;
    if (photo.rarity === 'super_rare') return Life.value(master, 'cheki_super_rare_scale', 2);
    if (photo.rarity === 'rare') return Life.value(master, 'cheki_rare_scale', 1.5);
    return 1;
  },
  photo_count(s, id) {
    let count = 0;
    for (const p of s.photos || []) if (p.cheki_id === id) count += 1;
    return count;
  },
  gift_preference(master, characterId, itemId) {
    const cast = master.Characters[characterId];
    const item = itemId ? master.Items[itemId] : null;
    if (!cast || !item) return 'like';
    if (this.has(cast.loved_tags || [], item.tag)) return 'love';
    if (this.has(cast.liked_tags || [], item.tag)) return 'like';
    return 'thanks';
  },
  gift_gain(s, master, action, bonus = 0) {
    const pref = this.gift_preference(master, s.visit_character, action.item_id);
    const scale = pref === 'love' ? 3 : pref === 'like' ? 2 : 1;
    const [, base] = this.action_gain(s, master, action);
    const wanted = Math.floor(base * scale + 0.5) + bonus;
    return [this.affection_gain(master, this.character(s, s.visit_character), wanted), wanted];
  },

  act(s, master, actionId, roll, photoRoll) {
    const t = tr(master);
    const action = master.Actions[actionId];
    if (!action) return { error: t.err_not_for_cast };
    const reason = this.action_reason(s, master, action);
    if (reason) return { error: reason };

    const photo = actionId === 'cheki' ? this.cheki(master, s.visit_character, photoRoll != null ? photoRoll : roll) : null;
    if (actionId === 'cheki' && !photo) return { error: t.err_cheki_none };
    const isNew = photo != null && this.photo_count(s, photo.id) === 0;
    const chance = this.chance(s, master, action);
    const success = roll * 100 < this.rolled_chance(master, chance);
    const arousal = this.action_arousal(s, action);
    const r = this.character(s, s.visit_character);
    const knownProfiles = this.profile_snapshot(master, r);

    s.money -= action.cost;
    s.visit_spent += action.cost;
    s.turns -= 1;
    s.visit_actions += 1;
    const here = master.States && master.States[s.visit_state_id || ''];
    if (s.turns <= 0 && here && here.finish === 'inside') s.turns = 1;
    s.minute += Life.value(master, 'action_minutes', 10);
    Life.spend_action(s, master);
    s.repeat_count = s.last_action === actionId ? (s.repeat_count || 0) + 1 : 0;
    s.last_action = actionId;
    const ring = this.is_ring(master, action);
    if (action.category === 'gift') {
      this.inventory(s, action.item_id, -1);
      if (!ring) r.gift_day = s.day;
    }

    const specialItem = action.category === 'gift' && !ring ? master.Items[action.item_id] : null;
    const specialMoment = specialItem && specialItem.gift_moment ? specialItem.gift_moment : null;
    const firstSpecial =
      specialMoment != null && !(this.has_flag(r, 'received_' + action.item_id) || this.has(r.learned_topics, actionId));
    let wished = false;
    let gain = 0;
    let appeal = 0;
    let heatGain = 0;
    let muraGain = 0;
    let comfortGain = 0;
    let errandSteps = null;

    if (success) {
      [gain, appeal] = this.action_gain(s, master, action);
      if (action.category === 'gift') {
        let bonus = 0;
        wished = this.has_flag(r, 'want_' + (action.item_id || ''));
        if (LineRef && !ring) [bonus, errandSteps] = LineRef.errand_gift(s, master, r, action.item_id);
        [gain, appeal] = this.gift_gain(s, master, action, bonus);
      }
      if (specialMoment) this.grant_flag(r, 'received_' + action.item_id);
      const rarity = this.cheki_scale(master, photo);
      if (rarity !== 1) {
        appeal = Math.floor(appeal * rarity + 0.5);
        gain = this.affection_gain(master, r, appeal);
      }
      r.affection += gain;
      [heatGain, muraGain] = this.arouse(r, arousal * rarity);
      const ease =
        actionId === 'cheki'
          ? Life.value(master, 'cheki_comfort', 8)
          : action.category === 'gift'
            ? Life.value(master, 'gift_comfort', 15)
            : action.category === 'order'
              ? Life.value(master, 'order_comfort', 10)
              : 0;
      comfortGain = this.add_comfort(s, ease * Math.max(0.125, Math.pow(0.5, Life.repetition(s, actionId))));
      this.note_peak(s, r);
      r.bladder = clamp((r.bladder || 0) + (action.bladder_gain || 0), 0, 100);
      if (!r.learned_topics.includes(actionId)) r.learned_topics.push(actionId);
      if (photo) this.grant_flag(r, 'cheki_taken');
      else if (action.category === 'order') this.grant_flag(r, 'ordered');
      if (photo) {
        s.photos = s.photos || [];
        s.photos.push({ cheki_id: photo.id, day: s.day, minute: s.minute, visit_number: r.visits });
        s.pending_cheki_id = photo.id;
      }
      s.visit_successes += 1;
    }

    s.visit_action_history = s.visit_action_history || [];
    s.visit_action_history.push(actionId);
    const restroom = (r.bladder || 0) >= 100;
    if (restroom) r.bladder = 0;

    const count = Math.max(0, s.visit_actions - 1);
    let steps = this.action_steps(master, r, action, success, count);
    let chekiH = false;
    if (success && photo) {
      chekiH = photo.rarity === 'super_rare';
      const moment = this.moment_steps(s, master, chekiH ? 'cheki_shot_h' : 'cheki_shot', count);
      if (moment.length > 0) steps = moment;
    } else if (success && action.category === 'gift' && !ring && !this.is_aphrodisiac(master, action)) {
      let special = [];
      if (specialMoment) {
        const ids = [];
        if (wished && firstSpecial) ids.push(specialMoment + '_wish');
        ids.push(firstSpecial ? specialMoment : specialMoment + '_again');
        special = this.first_moment_steps(s, master, ids, count);
      }
      const pref = this.gift_preference(master, s.visit_character, action.item_id);
      const moment = this.first_moment_steps(s, master, ['gift_' + pref], count);
      if (special.length > 0) steps = special;
      else if (errandSteps) steps = errandSteps;
      else if (moment.length > 0) steps = moment;
    }

    return {
      success,
      gain,
      appeal,
      chance,
      action,
      restroom,
      cheki: success ? photo : null,
      new_photo: isNew,
      ring: success && ring,
      cheki_h: chekiH,
      cheki_scale: success ? this.cheki_scale(master, photo) : 1,
      discoveries: this.profile_discoveries(master, r, knownProfiles),
      steps,
      heat_gain: heatGain,
      muramura_gain: muraGain,
      comfort_gain: comfortGain,
      special_gift: success && specialMoment ? { moment: specialMoment, first: firstSpecial, wished: wished && firstSpecial } : null,
    };
  },

  action_variants(master, record, action, success) {
    return group_variants(
      stage_rows(master, record, line_rows(master.ActionLines, record.character_id, 'action_id', action.id, success ? 'success' : 'failure'))
    );
  },
  action_steps(master, record, action, success, count) {
    const vars = this.action_variants(master, record, action, success);
    if (vars.length === 0) return [];
    return vars[count % vars.length].steps;
  },
  moment_variants(master, record, momentId) {
    return group_variants(stage_rows(master, record, line_rows(master.MomentLines, record.character_id, 'moment_id', momentId, 'success')));
  },
  moment_steps(s, master, momentId, count) {
    const record = this.character(s, s.visit_character);
    const vars = this.moment_variants(master, record, momentId);
    if (vars.length === 0) return [];
    const idx = (count != null ? count : s.visit_actions || 0) % vars.length;
    return vars[idx].steps;
  },
  first_moment_steps(s, master, ids, count) {
    for (const id of ids) {
      const steps = this.moment_steps(s, master, id, count);
      if (steps.length > 0) return steps;
    }
    return [];
  },

  extension_price(s, master) {
    const shop = master.Shops[s.visit_shop || ''];
    return Math.floor(((shop ? shop.entry_fee : 0) * Life.value(master, 'extension_fee_rate', 67)) / 100) * 100;
  },
  extension_reason(s, master, offer = false) {
    const t = tr(master);
    if (!s.visit_active || s.visit_closing || (s.turns <= 0 && !offer)) return t.err_time_over;
    const shop = master.Shops[s.visit_shop || ''];
    if (!shop) return t.err_time_over;
    if (s.money < this.extension_price(s, master)) return t.err_extend_money;
    const extTurns = Life.value(master, 'extension_turns', 4);
    const actMins = Life.value(master, 'action_minutes', 10);
    if (s.minute + (Math.max(0, s.turns) + extTurns) * actMins > shop.close_minute) return t.err_extend_closing;
    return Life.action_reason(s, master);
  },
  extend(s, master) {
    const t = tr(master);
    if (s.pending_cheki_id) return t.err_take_cheki_first;
    if (!s.visit_active || s.turns <= 0 || s.visit_closing) return t.err_time_over;
    if (this.flag(s, 'visit:endless')) return t.err_endless_now;
    const why = this.extension_reason(s, master);
    if (why) return why;
    const price = this.extension_price(s, master);
    const turns = Life.value(master, 'extension_turns', 4);
    s.money -= price;
    s.visit_spent += price;
    s.turns += turns;
    s.extended = true;
    s.extensions = (s.extensions || 0) + 1;
    return null;
  },

  leave(s, master) {
    if (!s.visit_active || s.pending_cheki_id) return false;
    s.visit_active = false;
    s.visit_closing = false;
    s.visit_flags = [];
    s.scene_action_id = '';
    s.visit_state_id = 'idle';
    s.hand = [];
    s.topic_heat = [];
    s.card_cooldowns = [];
    s.card_recent = [];
    s.guaranteed = 0;
    s.gold_drawn = false;
    s.janken_pending = false;
    s.rerolls_used = 0;
    s.pending_her_turn_id = '';
    s.visit_words = [];
    s.streak_key = '';
    s.streak_count = 0;
    s.minute += master ? Life.value(master, 'leave_minutes', 60) : 60;
    return true;
  },

  chain_bonus(master, chain) {
    if (chain < 2) return 0;
    const b2 = Life.value(master, 'chain_bonus_2', 0.15);
    const b5 = Life.value(master, 'chain_bonus_5', 0.5);
    const b10 = Life.value(master, 'chain_bonus_10', 1.5);
    if (chain <= 5) return b2 + ((b5 - b2) * (chain - 2)) / 3;
    if (chain <= 10) return b5 + ((b10 - b5) * (chain - 5)) / 5;
    return b10 + ((b10 - b5) / 5) * (chain - 10);
  },
  h_result(s, master) {
    if (!s.visit_active || this.has(s.visit_flags || [], 'visit:h_result')) return null;
    const record = this.character(s, s.visit_character);
    const orgasms = s.climax_count || 0;
    const finishes = s.h_finishes || [];
    if (orgasms === 0 && finishes.length === 0) return null;
    s.visit_flags.push('visit:h_result');
    const counts = { inside: 0, face: 0, mouth: 0, breasts: 0, hand: 0 };
    for (const k of finishes) counts[k] = (counts[k] || 0) + 1;
    const squirts = s.h_squirts || 0;
    const base =
      orgasms * Life.value(master, 'h_orgasm_affection', 3) +
      counts.inside * Life.value(master, 'h_inside_affection', 8) +
      (finishes.length - counts.inside) * Life.value(master, 'h_finish_affection', 5) +
      squirts * Life.value(master, 'h_squirt_affection', 4);
    const chain = s.h_chain_best || 0;
    const bonus = this.chain_bonus(master, chain);
    const total = Math.floor(base * (1 + bonus) + 0.5);
    const gain = this.affection_gain(master, record, total);
    record.affection += gain;
    const result = {
      orgasms,
      chain,
      finishes: counts,
      ejaculations: finishes.length,
      squirts,
      base,
      bonus,
      affection: total,
      gain,
      best_chain: record.best_chain || 0,
      best_orgasms: record.best_orgasms || 0,
      all_best_chain: s.h_best_chain || 0,
      new_chain: chain >= 2 && chain > (record.best_chain || 0),
      new_orgasms: orgasms > (record.best_orgasms || 0),
      new_all: chain >= 2 && chain > (s.h_best_chain || 0),
    };
    record.best_chain = Math.max(record.best_chain || 0, chain);
    record.best_orgasms = Math.max(record.best_orgasms || 0, orgasms);
    s.h_best_chain = Math.max(s.h_best_chain || 0, chain);
    s.h_best_orgasms = Math.max(s.h_best_orgasms || 0, orgasms);
    return result;
  },
  arousal_result(s, master) {
    if (!s.visit_active || this.has(s.visit_flags || [], 'visit:arousal_result')) return null;
    const record = this.character(s, s.visit_character);
    const doki = record.excitement || 0;
    const mura = record.muramura || 0;
    const total = Math.floor(doki / Life.value(master, 'doki_affection_step', 20) + mura / Life.value(master, 'mura_affection_step', 10) + 1e-9);
    if (total <= 0) return null;
    s.visit_flags = s.visit_flags || [];
    s.visit_flags.push('visit:arousal_result');
    const gain = this.affection_gain(master, record, total);
    record.affection += gain;
    return { doki, mura, affection: total, gain };
  },

  home_period(minute) {
    const time = minute % 1440;
    if (time >= 300 && time < 720) return 'morning';
    if (time >= 720 && time < 1020) return 'day';
    if (time >= 1020 && time < 1200) return 'evening';
    return 'night';
  },
  next_home_time(s) {
    for (const time of [720, 1020, 1200]) if (s.minute < time) return time;
    return null;
  },
  pass_time(s, master) {
    const t = tr(master);
    if (s.visit_active) return t.err_pass_visit;
    const nextTime = this.next_home_time(s);
    if (!nextTime) return t.err_pass_late;
    s.minute = nextTime;
    Life.change(s, 0, 12);
    Life.expire(s);
    return null;
  },

  epilogue_count(s) {
    let count = 0;
    for (const r of s.records || []) if (this.has_flag(r, 'epilogue_seen')) count += 1;
    return count;
  },
  achieved(s, id) {
    for (const row of (s.achievements && s.achievements.got) || []) if (row.id === id) return true;
    return false;
  },
  in_stock(s, item) {
    const req = Math.max(item.required_epilogues || 0, item.after_epilogue ? 1 : 0);
    if (req > 0 && this.epilogue_count(s) < req) return false;
    if (item.required_achievement_id && !this.achieved(s, item.required_achievement_id)) return false;
    return true;
  },
  book(s, id) {
    return this.has(s.skills || [], id);
  },
  books_read(s, ids) {
    let count = 0;
    for (const id of ids) if (this.book(s, id)) count += 1;
    return count;
  },
  buy(s, master, itemId) {
    const t = tr(master);
    const item = master.Items[itemId];
    if (!item) return t.err_buy_none;
    const closed = this.shop_status(s, master, item.shop_id);
    if (closed) return closed;
    s.skills = s.skills || [];
    if (item.kind === 'skill' && s.skills.includes(item.id)) return t.err_book_read;
    if (item.work_rank && (s.work_rank || 1) < item.work_rank) return t.err_book_not_arrived;
    if (!this.in_stock(s, item)) return item.kind === 'skill' ? t.err_book_not_arrived : t.err_item_not_arrived;
    if (s.money < item.price) return t.err_no_money;
    s.money -= item.price;
    if (item.kind === 'skill') s.skills.push(item.id);
    else this.inventory(s, item.id, 1);
    return null;
  },

  prepare_sleep(s, master) {
    const t = tr(master);
    if (s.visit_active) return t.err_pass_visit;
    if (s.sleep_pending) return null;
    s.sleep_pending = true;
    s.relation_reports = s.relation_reports || [];
    for (const r of s.records || []) {
      r.excitement = 0;
      r.muramura = 0;
      r.bladder = 0;
      r.ecstasy = 0;
      r.broken = false;
      const from = this.relationship(master, r);
      const [up, held] = this.promotion(master, r);
      if (up) {
        r.relationship_id = up.id;
        const learned = this.rescue_closed_profiles(master, r);
        const note = learned > 0 ? t.learned_note(learned) : '';
        s.relation_reports.push({ character_id: r.character_id, from_id: from.id, to_id: up.id, blocked: false, hint: note });
      } else if (held && this.grant_flag(r, 'gate_notice_' + held.id)) {
        s.relation_reports.push({ character_id: r.character_id, from_id: from.id, to_id: held.id, blocked: true, hint: held.gate_hint });
      }
    }
    return null;
  },
  finish_sleep(s, master) {
    const t = tr(master);
    if (s.visit_active) return t.err_pass_visit;
    if (!s.sleep_pending) return null;
    Life.sleep(s, master);
    s.day += 1;
    s.minute = Life.value(master, 'morning_minute', 540);
    s.sleep_pending = false;
    Life.expire(s);
    Life.unlock(s);
    this.deliver_messages(s, master);
    return null;
  },

  reset_relationship(s, master, id) {
    const t = tr(master);
    if (s.visit_active) return t.err_use_place;
    if (!master.Characters[id]) return t.err_not_for_cast;
    if (this.quantity(s, 'memory_light') < 1) return t.err_no_item;
    Life.unlock(s);
    this.inventory(s, 'memory_light', -1);
    s.records = (s.records || []).filter((r) => r.character_id !== id);
    this.character(s, id);
    s.messages = (s.messages || []).filter((m) => m.character_id !== id);
    s.scheduled_messages = (s.scheduled_messages || []).filter((m) => m.character_id !== id);
    s.relation_reports = (s.relation_reports || []).filter((m) => m.character_id !== id);
    return null;
  },

  visit_greeting(s, master) {
    const record = this.character(s, s.visit_character);
    const opening = s.visit_opening || '';
    const ids = opening === 'greeting_consecutive' || opening === 'greeting_long_absence' ? [opening, 'greeting'] : ['greeting'];
    return this.first_moment_steps(s, master, ids, Math.max(0, (record.visits || 1) - 1));
  },
  knows_name(record) {
    return this.has_flag(record, 'her_name_known') || this.has(record.revealed || [], 'name');
  },
  call_name(s, master, characterId) {
    const t = tr(master);
    const name = s.player_name && s.player_name.trim() ? s.player_name.trim() : t.you_default;
    const id = characterId || s.visit_character || '';
    const cast = master ? master.Characters[id] || master.Characters[this.focus_cast(s, master)] : null;
    if (!cast) return name + t.default_suffix;
    const record = (s.records || []).find((r) => r.character_id === id);
    const close = record != null && this.has_flag(record, 'call_changed');
    return name + (close ? cast.call_suffix_close ?? '' : cast.call_suffix ?? '');
  },
  personalize(s, value, master, characterId) {
    if (value == null) return '';
    const t = tr(master);
    const name = s.player_name && s.player_name.trim() ? s.player_name.trim() : t.you_default;
    let text = String(value);
    if (text.includes('{YOU}')) {
      const call = this.call_name(s, master, characterId);
      text = text.split('{YOU}').join(call);
    }
    text = text.split('{NAME}').join(name).split('{You}').join(name).split('〇〇').join(name);
    return text;
  },
  set_name(s, value, master) {
    const t = tr(master);
    const clean = String(value || '').replace(/[\x00-\x1f\x7f\u2028\u2029]/g, '').replace(/^[\s　]+|[\s　]+$/g, '');
    if (!clean) return t.err_name_empty;
    if (Array.from(clean).length > 12) return t.err_name_long;
    s.player_name = clean;
    s.name_confirmed = true;
    return null;
  },

  deliver_messages(s, master) {
    s.messages = s.messages || [];
    s.scheduled_messages = s.scheduled_messages || [];
    let delivered = 0;
    let i = 0;
    while (i < s.scheduled_messages.length) {
      const row = s.scheduled_messages[i];
      const record = this.character(s, row.character_id);
      const due =
        record.contact &&
        !(s.visit_active && s.visit_character === row.character_id) &&
        !(row.hold && LineRef && LineRef.unsend_pending(s, row.character_id)) &&
        (row.day < s.day || (row.day === s.day && row.minute <= s.minute));
      if (due && !(LineRef && LineRef.paced(row.character_id))) {
        s.scheduled_messages.splice(i, 1);
        let at = row.day * 1440 + row.minute;
        for (const m of s.messages) {
          if (m.character_id === row.character_id) at = Math.max(at, m.day * 1440 + m.minute);
        }
        at = Math.min(at, s.day * 1440 + s.minute);
        if (at >= s.day * 1440) {
          row.day = s.day;
          row.minute = at - s.day * 1440;
        } else {
          row.day = Math.floor(at / 1440);
          row.minute = at % 1440;
        }
        row.hold = false;
        s.messages.push(row);
        delivered += 1;
      } else {
        i += 1;
      }
    }
    return delivered;
  },

  deliver_next(s, master, characterId) {
    s.messages = s.messages || [];
    s.scheduled_messages = s.scheduled_messages || [];
    for (let i = 0; i < s.scheduled_messages.length; i++) {
      const row = s.scheduled_messages[i];
      if (row.character_id !== characterId) continue;
      const record = this.character(s, row.character_id);
      const due =
        record.contact &&
        !(s.visit_active && s.visit_character === row.character_id) &&
        !(row.hold && LineRef && LineRef.unsend_pending(s, row.character_id)) &&
        (row.day < s.day || (row.day === s.day && row.minute <= s.minute));
      if (due) {
        s.scheduled_messages.splice(i, 1);
        let at = row.day * 1440 + row.minute;
        for (const m of s.messages) {
          if (m.character_id === row.character_id) at = Math.max(at, m.day * 1440 + m.minute);
        }
        at = Math.min(at, s.day * 1440 + s.minute);
        if (at >= s.day * 1440) {
          row.day = s.day;
          row.minute = at - s.day * 1440;
        } else {
          row.day = Math.floor(at / 1440);
          row.minute = at % 1440;
        }
        row.hold = false;
        s.messages.push(row);
        return row;
      }
    }
    return null;
  },

  unread_messages(s) {
    let count = 0;
    for (const row of s.messages || []) if (row.direction === 'incoming' && !row.read) count += 1;
    return count;
  },

  start_work(s, master) {
    const t = tr(master);
    if (s.visit_active) return t.err_work_visit;
    const reason = this.shop_status(s, master, 'diner');
    if (reason) return reason;
    if (s.minute + Life.value(master, 'work_minutes', 180) > master.Shops.diner.close_minute) return t.err_work_late;
    Life.change(s, -Life.value(master, 'work_hunger', 25), -Life.value(master, 'work_spirit', 20));
    s.minute += Life.value(master, 'work_minutes', 180);
    return null;
  },
};
