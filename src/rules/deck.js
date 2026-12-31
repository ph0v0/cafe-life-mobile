// 1:1 faithful port of scripts/deck.luau (1,667 lines)
import { Rules, Life, Trial, Restroom } from './core_rules.js';
import { tr, clamp } from './i18n_strings.js';

const RARITY_WEIGHT = { common: 1, uncommon: 0.55, rare: 0.22, gold: 0 };
const KIND_WEIGHT = { talk: 1, ask: 0.9, touch: 1, move: 0.8, stop: 1, special: 0, reply: 0, extend: 0 };
const DEEP_TOPICS = { family: true, past: true, dream: true, secret: true, advice: true, romance: true, promise: true };
const MOVE_SORT = {
  hug: 'hug',
  kiss: 'kiss',
  deep_kiss: 'deep_kiss',
  breasts: 'pose',
  m_open: 'pose',
  doggy: 'pose',
  nude_idle: 'undress',
};
const CONFIRMED = {
  her_name_known: true,
  name_known: true,
  contact_exchanged: true,
  confessed: true,
  proposed: true,
  call_changed: true,
};
const ROMANTIC = { hug: true, kiss: true, deep_kiss: true, nude_hug: true, nude_deep_kiss: true };
const ROMANCE_MOVE = { hug: true, kiss: true, deep_kiss: true };
const AUTHORED_REF = { chat: 0.9, ask: 0.9, deep: 0.85, flirt: 0.9, lewd: 0.3, nude: 0.65, foreplay: 0.42, insertion: 0.3 };
const HEAVY_TOPICS = { erogenous: true, breasts: true, underwear: true, butt: true };
const CLIT_WORDS = ['クリ', '陰核', '尿道', '阴蒂', '尿道'];
const INSIDE_WORDS = ['割れ目', '秘部', '膣', '中を', '中まで', '指を入れ', '指入れ', '出し入れ', '掻き回', 'かき回', 'Gスポット', '手マン', '深处', '手指', '体内', 'G点', '蜜穴'];
const RETURN_MOOD = [1, 0.85, 0.6, 0.35, 0.2];
const FALLBACK = {
  great: ['great', 'success'],
  success: ['success'],
  partial: ['partial', 'failure'],
  failure: ['failure', 'partial'],
};

function logit(p) {
  const q = clamp(p, 0.01, 0.99);
  return Math.log(q / (1 - q));
}

function joined(state) {
  return state != null && (state.finish || '') === 'inside';
}

function chained(card) {
  for (const flag of card.require_flags || []) {
    if (flag.startsWith('visit:')) return true;
  }
  return false;
}

function asked_slot(master, card) {
  if (card.kind !== 'ask') return null;
  for (const key of card.reveal_profile_ids || []) {
    const slot = (master.ProfileSlots || {})[key];
    if (slot && slot.ask_sort) return slot;
  }
  return null;
}

function is_visit_flag(flag) {
  return flag.startsWith('visit:');
}

function count_of(list, key, id) {
  for (const row of list || []) {
    if (row[key] === id) return row.count ?? row.turns ?? 0;
  }
  return 0;
}

function bump_count(record, cardId) {
  record.card_counts = record.card_counts || [];
  for (const row of record.card_counts) {
    if (row.card_id === cardId) {
      row.count += 1;
      return;
    }
  }
  record.card_counts.push({ card_id: cardId, count: 1 });
}

function set_cooldown(s, cardId, turns) {
  s.card_cooldowns = s.card_cooldowns || [];
  for (const row of s.card_cooldowns) {
    if (row.card_id === cardId) {
      row.turns = Math.max(row.turns, turns);
      return;
    }
  }
  if (turns > 0) s.card_cooldowns.push({ card_id: cardId, turns });
}

function tick_cooldowns(s) {
  s.card_cooldowns = s.card_cooldowns || [];
  for (let i = s.card_cooldowns.length - 1; i >= 0; i--) {
    s.card_cooldowns[i].turns -= 1;
    if (s.card_cooldowns[i].turns <= 0) s.card_cooldowns.splice(i, 1);
  }
}

export const Deck = {
  HAND_SIZE: 3,
  HAND_BOOK: 'choices_book',
  JANKEN_BOOK: 'janken_book',
  CLIMAX_ECSTASY: 100,
  CREAMPIE_STATES: ['missionary', 'doggy_sex', 'cowgirl'],
  ENDLESS: 'visit:endless',
  INSIDE_FLAG: 'came_inside',
  STREAK: [1, 0.67, 0.5, 0.33, 0.17],
  TALK_SORT: { chat: true, ask: true, deep: true, flirt: true },
  REROLLS: 1,
  REROLL_BOOKS: [
    'reroll_book',
    'reroll_book_2',
    'reroll_book_3',
    'reroll_book_4',
    'reroll_book_5',
    'reroll_book_6',
    'reroll_book_7',
    'reroll_book_8',
    'reroll_book_9',
  ],

  gold_card(master, characterId) {
    let best = null;
    for (const [id, card] of Object.entries(master.Cards || {})) {
      if (card.kind === 'special' && this.card_applies(card, characterId) && (best === null || card.order < master.Cards[best].order)) {
        best = id;
      }
    }
    return best;
  },
  knows_janken(s) {
    return Rules.has(s.skills || [], this.JANKEN_BOOK);
  },
  extend_card(master) {
    for (const card of Object.values(master.Cards || {})) {
      if (card.kind === 'extend') return card;
    }
    return null;
  },
  hand_size(s) {
    return this.HAND_SIZE + (Rules.has(s.skills || [], this.HAND_BOOK) ? 1 : 0);
  },
  h_state(state) {
    return state != null && state.kind !== 'clothed';
  },
  sensitivity(s, master) {
    return Math.min(Life.value(master, 'orgasm_sensitivity_max', 2), 1 + (s.h_chain || 0) * Life.value(master, 'orgasm_sensitivity_step', 0.25));
  },
  ecstasy_scale(s, master) {
    return (1 + this.stage(s, master) * Life.value(master, 'ecstasy_bond_step', 0.1)) * this.sensitivity(s, master);
  },
  endurance(s, master) {
    return Life.buff(s, 'endurance') ? Life.value(master, 'endurance_scale', 0.5) : 1;
  },
  bladder_gain(master, card) {
    const label = card.label || '';
    for (const w of CLIT_WORDS) if (label.includes(w)) return Life.value(master, 'bladder_clit', 10);
    for (const w of INSIDE_WORDS) if (label.includes(w)) return Life.value(master, 'bladder_inside', 5);
    return 0;
  },
  turn_share(s, master, state, decay) {
    if (!this.h_state(state)) return [0, 0, 0];
    return [
      (state.ecstasy_turn || 0) * decay * this.ecstasy_scale(s, master),
      (state.ejaculation_turn || 0) * this.endurance(s, master),
      state.bladder_turn || 0,
    ];
  },
  finish_rate(s, master) {
    const v = s.h_ejac || 0;
    if (v <= 0) return 0;
    if (v >= 100) return Life.value(master, 'finish_rate_limit', 80);
    return Life.value(master, 'finish_rate_' + clamp(Math.floor(v / 25) + 1, 1, 4), 5);
  },
  finish_card(s, master) {
    const state = this.state(s, master);
    if (!(state.finish || '')) return null;
    for (const card of Object.values(master.Cards || {})) {
      if (card.climax && this.card_applies(card, s.visit_character) && Rules.has(card.state_ids, state.id)) return card;
    }
    return null;
  },
  mouth_chance(s, master) {
    const record = Rules.character(s, s.visit_character);
    const e = clamp((record.ecstasy || 0) / 100, 0, 1);
    return (Life.value(master, 'mouth_finish_base', 3) + Life.value(master, 'mouth_finish_ecstasy', 27) * e * e) / 100;
  },
  after_h_moment(s) {
    if (!Rules.flag(s, 'visit:h_played')) return null;
    if (Rules.flag(s, 'visit:inside')) return 'after_h_inside';
    if (Rules.flag(s, 'visit:ejaculated')) return 'after_h_ejaculated';
    return 'after_h_no_ejaculation';
  },
  return_moment(state) {
    if (state.id === 'kiss' || state.id === 'deep_kiss' || state.id === 'nude_deep_kiss') return 'return_kiss';
    if (state.kind === 'clothed') return 'return_clothed';
    if (state.kind === 'nude') return 'return_nude';
    return 'return_sex';
  },

  state(s, master) {
    const id = s.visit_state_id || 'idle';
    return (master.States && master.States[id]) || (master.States && master.States.idle) || { id: 'idle', kind: 'clothed' };
  },
  level(record, state) {
    let lv = Rules.arousal_stage(record);
    if (state && state.level_floor) lv = Math.max(lv, state.level_floor);
    return lv;
  },
  level_label(level, master) {
    const labels = tr(master).level_labels;
    return labels[clamp(level, 0, 4)] || labels[0];
  },
  settle_arousal(record, state) {
    const floor = state ? state.level_floor || 0 : 0;
    if (floor >= 2) record.excitement = 100;
    if (floor >= 3) record.muramura = 100;
    if ((record.ecstasy || 0) >= this.CLIMAX_ECSTASY) {
      record.excitement = 100;
      record.muramura = 100;
    }
  },
  openness(record) {
    return clamp(((record.excitement || 0) + (record.muramura || 0)) / 200, 0, 1);
  },
  h_time(record, state) {
    return Rules.arousal_stage(record) >= 2 || state.kind !== 'clothed';
  },

  sort_id(master, card, state) {
    if (card.kind === 'reply' || card.kind === 'stop' || card.kind === 'special' || card.climax) return 'sure';
    if (card.moment_id || card.system_action || (card.action_ids && card.action_ids.length > 0)) return 'sure';
    for (const flag of card.grant_flags || []) if (CONFIRMED[flag]) return 'sure';
    if (card.follow_up) return chained(card) ? 'chain' : 'sure';
    if (card.kind === 'move') {
      const target = master.States[card.next_state || ''];
      if (!target) return 'sure';
      if (MOVE_SORT[target.id]) return MOVE_SORT[target.id];
      if (target.kind === 'nude') return 'nude';
      return (target.level_floor || 0) >= 4 ? 'insertion' : 'foreplay';
    }
    if (state.id !== 'idle') return state.kind === 'clothed' ? 'in_clothed' : 'in_h';
    if (card.kind === 'touch') return 'touch';
    const slot = asked_slot(master, card);
    if (slot) return slot.ask_sort;
    let lewd = false;
    let deep = false;
    for (const id of card.topic_ids || []) {
      const topic = master.Topics[id];
      if (topic && topic.group === 'lewd') lewd = true;
      if (DEEP_TOPICS[id]) deep = true;
    }
    const heated = (card.heat_gain || 0) >= 3;
    if (lewd && (heated || card.chance_model === 'closer')) return 'lewd';
    if (deep) return 'deep';
    if (heated) return 'flirt';
    return card.kind === 'ask' ? 'ask' : 'chat';
  },
  sort(master, card, state) {
    const id = this.sort_id(master, card, state);
    return [(master.CardSorts || {})[id], id];
  },
  sort_label(master, card, state) {
    const [sort] = this.sort(master, card, state);
    if (!sort) return '';
    return card.kind === 'ask' && sort.label_ask ? sort.label_ask : sort.label;
  },

  card_weight(master, card, sortId) {
    if (sortId === 'touch') {
      let weight = card.level_min <= 0 ? Life.value(master, 'touch_light', 0.5) : card.level_min >= 2 ? Life.value(master, 'touch_heavy', -0.6) : 0;
      for (const id of card.topic_ids || []) {
        if (HEAVY_TOPICS[id]) {
          weight += Life.value(master, 'touch_heavy_topic', -0.3);
          break;
        }
      }
      return weight;
    }
    if (sortId === 'pose') return card.next_state === 'm_open' ? 0.1 : -0.1;
    const slot = asked_slot(master, card);
    if (slot) return slot.ask_weight || 0;
    const ref = AUTHORED_REF[sortId];
    if (ref && card.base_chance < 100) return clamp((logit(card.base_chance / 100) - logit(ref)) * 0.6, -1.5, 1.5);
    return 0;
  },
  topic_arousal(master, card) {
    const values = [];
    for (const id of card.topic_ids || []) {
      const topic = master.Topics[id];
      if (topic && (topic.arousal || 0) > 0) values.push(topic.arousal);
    }
    if (values.length === 0) return 0;
    values.sort((a, b) => b - a);
    let total = values[0];
    for (let i = 1; i < values.length; i++) if (values[i] >= 3) total += 1;
    return Math.min(total, Life.value(master, 'talk_topic_arousal_cap', 8));
  },
  stage(s, master) {
    return Rules.relationship(master, Rules.character(s, s.visit_character)).order;
  },
  bond(s, master) {
    return Math.pow(this.stage(s, master), Life.value(master, 'bond_curve', 0.9));
  },

  streak_key(master, card, state, sortId) {
    const id = sortId || this.sort_id(master, card, state);
    const sort = (master.CardSorts || {})[id];
    if (!sort || !sort.decays) return null;
    return state.id === 'idle' ? 'c:' + id : 's:' + state.id;
  },
  streak_scale(s, key) {
    if (!key || key !== (s.streak_key || '')) return 1;
    return this.STREAK[clamp(s.streak_count || 0, 0, this.STREAK.length - 1)];
  },

  effects_raw(s, master, card, scale) {
    const state = this.state(s, master);
    const [sort, sortId] = this.sort(master, card, state);
    const record = Rules.character(s, s.visit_character);
    const out = { sort: sortId, comfort: 0, arousal: 0, ecstasy: 0, ejac: 0, bladder: 0, affection: 0, decay: 1, cap: 0 };
    const again = Math.pow(0.5, Life.repetition(s, 'card:' + card.id));

    if (sortId === 'sure' || !sort) {
      out.arousal = (card.heat_gain || 0) * Life.value(master, 'arousal_heat_scale', 1) * scale;
      out.ecstasy = (card.ecstasy_gain || 0) * scale;
      out.affection = (card.affection_gain || 0) * scale;
      if (card.kind === 'reply') out.comfort = Life.value(master, 'reply_comfort', 8) * scale;
      if (card.climax) {
        out.affection = 0;
        out.ecstasy = 0;
      }
      if (card.moment_id === 'word_cute') {
        out.arousal = Life.value(master, 'cute_word_arousal', 14) * scale;
        out.affection = Life.value(master, 'cute_word_affection', 2) * scale;
        out.cap = ((master.CardSorts && master.CardSorts.flirt) || { arousal_cap: 90 }).arousal_cap;
      } else if (card.moment_id === 'word_like' || card.moment_id === 'word_love') {
        out.affection = Life.value(master, 'love_word_affection', 8) * scale;
        out.cap = ((master.CardSorts && master.CardSorts.flirt) || { arousal_cap: 90 }).arousal_cap;
      }
      return out;
    }

    if (sortId === 'chain') {
      out.comfort = sort.comfort_gain * scale;
      out.affection = sort.affection_gain * scale;
      out.arousal = Math.max(card.heat_gain || 0, this.topic_arousal(master, card)) * scale;
      out.cap = ((master.CardSorts && master.CardSorts.flirt) || { arousal_cap: 90 }).arousal_cap;
      return out;
    }

    const decay = this.streak_scale(s, this.streak_key(master, card, state, sortId));
    const amount = scale * decay * again;
    const talk = card.kind === 'talk' || card.kind === 'ask';
    const inside = sortId === 'in_clothed' || sortId === 'in_h';
    out.decay = decay * again;
    const ease = this.h_time(record, state) ? sort.comfort_gain_h : sort.comfort_gain;
    out.comfort = ease < 0 ? ease : ease * amount;

    let arousal = sort.arousal_gain;
    if (sortId === 'chat' || sortId === 'ask' || sortId === 'deep' || sortId === 'flirt' || sortId === 'lewd') {
      arousal += this.topic_arousal(master, card);
    } else if (sortId === 'touch') {
      arousal *= clamp(1 - 0.3 * this.card_weight(master, card, sortId), 0.7, 1.4);
    } else if (inside) {
      arousal = (state.arousal_turn ?? arousal) * (talk ? Life.value(master, 'in_state_talk_scale', 0.67) : 1);
    }
    out.arousal = arousal * amount;
    out.cap = sort.arousal_cap;

    const target = card.kind === 'move' ? master.States[card.next_state || ''] || state : state;
    if (target.kind !== 'clothed') {
      const talkScale = talk ? Life.value(master, 'in_state_talk_scale', 0.67) : 1;
      const cardEcstasy = sort.ecstasy_gain * (sortId === 'in_h' ? talkScale : 1) * scale * again;
      const cardEjac = (sort.ejaculation_gain || 0) * (sortId === 'in_h' ? talkScale : 1) * scale;
      if (sortId === 'in_h') {
        const [turnEcstasy, turnEjac, turnBladder] = this.turn_share(s, master, state, decay);
        out.ecstasy = cardEcstasy * decay * this.ecstasy_scale(s, master) + turnEcstasy;
        out.ejac = cardEjac + turnEjac;
        out.bladder = this.bladder_gain(master, card) * scale + turnBladder;
      } else {
        out.ecstasy = cardEcstasy * this.ecstasy_scale(s, master);
        out.ejac = cardEjac;
      }
      if (card.video) out.ecstasy *= Life.value(master, 'take_ecstasy_scale', 1.25);
    }

    let affection = sort.affection_gain;
    if (inside && ROMANTIC[state.id]) affection = Life.value(master, 'romantic_state_affection', 2);
    else if (sortId === 'nude' && ROMANTIC[card.next_state || '']) affection = Life.value(master, 'nude_romantic_affection', 5);
    out.affection = affection * amount;
    if (ROMANCE_MOVE[sortId]) {
      out.affection =
        affection * scale * decay * Math.pow(Life.value(master, 'repeat_affection_decay', 0.5), Life.repetition(s, 'romance:' + sortId));
    }
    return out;
  },

  effects(s, master, card, scale) {
    const out = this.effects_raw(s, master, card, scale);
    const target = card.kind === 'move' ? master.States[card.next_state || ''] : null;
    if (target && target.id !== this.state(s, master).id && (target.ejaculation_enter || 0) > 0 && scale >= 1) {
      out.ejac = (out.ejac || 0) + target.ejaculation_enter * this.endurance(s, master);
    }
    if (out.arousal > 0) {
      out.arousal *= 1 + this.stage(s, master) * Life.value(master, 'arousal_bond_step', 0.12);
      if ((Rules.character(s, s.visit_character).excitement || 0) >= 100) out.arousal *= Life.value(master, 'muramura_scale', 1.5);
      out.arousal = Life.arousal_gain(s, out.arousal);
    }
    return out;
  },

  refusal_hint(s, master, result) {
    const t = tr(master);
    const sort = (master.CardSorts || {})[result.sort || ''];
    if (!sort || sort.opens === 'sure') return null;
    if ((result.sort === 'chat' || result.sort === 'ask' || result.sort === 'deep' || result.sort === 'flirt') && (s.spirit ?? 85) < 60) {
      return t.refusal_spirit;
    }
    if (sort.opens === 'comfort') return t.refusal_comfort;
    if (sort.opens === 'arousal') return t.refusal_arousal;
    return t.refusal_both;
  },
  return_chance(s, master, record, state) {
    const turns = (s.streak_key || '') === 's:' + state.id ? s.streak_count || 0 : 1;
    let chance = Math.min(Life.value(master, 'her_return_max', 0.8), Life.value(master, 'her_return_step', 0.2) * Math.max(0, turns - 1));
    chance *= RETURN_MOOD[clamp(Rules.arousal_stage(record), 0, 4)];
    if (state.kind !== 'clothed') chance *= Life.value(master, 'her_return_nude', 0.5);
    return chance;
  },
  refusal(s, master, card) {
    const state = this.state(s, master);
    const [sort, sortId] = this.sort(master, card, state);
    if (!sort || sortId === 'sure' || sortId === 'chain') return [0, 0];
    const record = Rules.character(s, s.visit_character);
    return [-(this.h_time(record, state) ? sort.comfort_loss_h : sort.comfort_loss), sort.arousal_gain > 0 ? -sort.arousal_loss : 0];
  },

  heat(s, topicId) {
    for (const row of s.topic_heat || []) if (row.topic_id === topicId) return row.heat;
    return 0;
  },
  add_heat(s, topicId, delta) {
    s.topic_heat = s.topic_heat || [];
    for (const row of s.topic_heat) {
      if (row.topic_id === topicId) {
        row.heat = clamp(row.heat + delta, 0, 100);
        return;
      }
    }
    s.topic_heat.push({ topic_id: topicId, heat: clamp(delta, 0, 100) });
  },
  decay_heat(s) {
    s.topic_heat = s.topic_heat || [];
    for (let i = s.topic_heat.length - 1; i >= 0; i--) {
      s.topic_heat[i].heat = Math.floor(s.topic_heat[i].heat * 0.82);
      if (s.topic_heat[i].heat <= 2) s.topic_heat.splice(i, 1);
    }
  },
  hot_topics(s, master, count) {
    const rows = [];
    for (const row of s.topic_heat || []) {
      const topic = master.Topics[row.topic_id];
      if (topic && row.heat >= 8) rows.push({ topic, heat: row.heat });
    }
    rows.sort((a, b) => (a.heat !== b.heat ? b.heat - a.heat : a.topic.id < b.topic.id ? -1 : 1));
    return rows.slice(0, count);
  },

  card_count(record, cardId) {
    return count_of(record.card_counts, 'card_id', cardId);
  },
  cooldown(s, cardId) {
    return count_of(s.card_cooldowns, 'card_id', cardId);
  },
  flag_held(s, record, flag) {
    return is_visit_flag(flag) ? Rules.has(s.visit_flags || [], flag) : Rules.has_flag(record, flag);
  },
  card_applies(card, characterId) {
    const ids = card.character_ids;
    return !ids || ids.length === 0 || ids.includes(characterId);
  },
  endless(s) {
    return Rules.has(s.visit_flags || [], this.ENDLESS);
  },
  graph_move(master, card, state) {
    if (card.kind !== 'move' || !this.h_state(state)) return null;
    const target = master.States[card.next_state || ''];
    if (!target || !this.h_state(target) || target.id === 'nude_idle') return null;
    return Rules.has(state.moves || [], target.id);
  },

  card_reason(s, master, card, ignoreCooldown = false) {
    if (card.kind === 'event') return 'event';
    const record = Rules.character(s, s.visit_character);
    const state = this.state(s, master);
    if (!this.card_applies(card, s.visit_character)) return 'cast';
    const pending = s.pending_her_turn_id || '';
    if (card.kind === 'reply') {
      return pending !== '' && card.her_turn_id === pending ? null : 'reply';
    } else if (pending !== '') return 'pending';

    if (this.endless(s)) {
      let ok = false;
      if (!card.theme && card.kind !== 'special') {
        if (card.moment_id || (card.kind !== 'talk' && card.kind !== 'ask')) ok = true;
        for (const id of card.state_ids || []) if (id !== 'idle') ok = true;
        for (const id of card.topic_ids || []) {
          const topic = master.Topics[id];
          if (topic && topic.group === 'lewd') ok = true;
        }
      }
      if (!ok) return 'endless';
    }

    if (card.kind === 'move' && !Trial.state_open(master.States[card.next_state || ''])) return 'trial';
    const order = this.stage(s, master);
    const low = card.min_relationship_id ? master.Relationships[card.min_relationship_id] : null;
    const high = card.max_relationship_id ? master.Relationships[card.max_relationship_id] : null;
    if ((low && order < low.order) || (high && order > high.order)) return 'stage';

    const graph = this.graph_move(master, card, state);
    if (graph != null) {
      if (!graph) return 'graph';
    } else if (card.state_ids && card.state_ids.length > 0) {
      if (!card.state_ids.includes(state.id)) return 'state';
    } else if (state.kind !== 'clothed') return 'state';

    if (card.climax) return 'climax';
    const lv = this.level(record, state);
    if (graph == null && (lv < card.level_min || lv > card.level_max)) return 'level';
    for (const flag of card.require_flags || []) if (!this.flag_held(s, record, flag)) return 'flag';
    for (const flag of card.forbid_flags || []) if (this.flag_held(s, record, flag)) return 'flag';
    if (card.once && Rules.has(record.card_done || [], card.id)) return 'once';
    if (!ignoreCooldown && card.kind !== 'stop' && this.cooldown(s, card.id) > 0) return 'cooldown';
    if (card.kind === 'stop' && !(state.return_state_id || '')) return 'nostop';
    if (card.kind === 'special' && (s.gold_drawn || (s.guaranteed || 0) > 0)) return 'gold';
    return null;
  },

  weight(s, master, card, level) {
    let w = RARITY_WEIGHT[card.rarity] ?? 1;
    if (w <= 0) return 0;
    w *= KIND_WEIGHT[card.kind] ?? 1;
    let pull = 0;
    for (const tid of card.topic_ids || []) pull += this.heat(s, tid);
    w *= 1 + pull / 50;
    if (Rules.has(s.card_recent || [], card.id)) w *= 0.35;
    if (card.level_min < level - 1) w *= 0.6;
    const state = this.state(s, master);
    if (card.kind === 'move' && card.next_state === 'handjob' && state.id === 'deep_kiss') {
      w *= Life.value(master, 'handjob_deep_kiss_weight', 2);
    }
    if (this.graph_move(master, card, state)) {
      w *= Life.value(master, 'h_move_weight', 0.5);
      const target = master.States[card.next_state || ''];
      if (joined(state)) w *= Life.value(master, 'h_switch_weight', 0.3);
      else if (joined(target)) w *= Life.value(master, 'h_insert_weight', 3);
      else if (target && target.finish) w *= Life.value(master, 'h_foreplay_weight', 1.5);
    }
    return w;
  },

  pool(s, master, ignoreCooldown = false) {
    const record = Rules.character(s, s.visit_character);
    const state = this.state(s, master);
    const lv = this.level(record, state);
    const entries = [];
    for (const card of Object.values(master.Cards || {})) {
      if (!this.card_reason(s, master, card, ignoreCooldown)) {
        const w = this.weight(s, master, card, lv);
        if (w > 0) entries.push({ card, weight: w, taken: false });
      }
    }
    entries.sort((a, b) => (a.card.id < b.card.id ? -1 : 1));
    return entries;
  },

  extend_ready(s, master) {
    if (this.endless(s) || s.turns <= 0 || s.turns > Life.value(master, 'extend_card_turns', 6)) return false;
    return Rules.extension_reason(s, master) == null;
  },

  deal(s, master, rng = Math.random, previousHand = null) {
    if (s.pending_her_turn_id && s.visit_active) {
      const replies = Object.values(master.Cards || {})
        .filter((c) => c.kind === 'reply' && c.her_turn_id === s.pending_her_turn_id && this.card_applies(c, s.visit_character))
        .sort((a, b) => a.order - b.order);
      s.hand = replies.map((c) => c.id);
      s.hand_epoch = (s.hand_epoch || 0) + 1;
      return replies;
    }
    if (!s.visit_active || s.turns <= 0 || s.visit_closing) {
      s.hand = [];
      return [];
    }

    const record = Rules.character(s, s.visit_character);
    const state = this.state(s, master);
    const lv = this.level(record, state);
    let pool = this.pool(s, master);
    const hand = [];
    const size = this.hand_size(s);

    const take = (filterFn, allowPrev = false) => {
      let total = 0;
      const cands = [];
      for (const e of pool) {
        if (!e.taken && (allowPrev || !Rules.has(previousHand, e.card.id)) && (!filterFn || filterFn(e.card))) {
          cands.push(e);
          total += e.weight;
        }
      }
      if (cands.length === 0) return null;
      let at = rng() * total;
      for (const e of cands) {
        at -= e.weight;
        if (at < 0) {
          e.taken = true;
          return e.card;
        }
      }
      const last = cands[cands.length - 1];
      last.taken = true;
      return last.card;
    };

    if (state.return_state_id && rng() < Life.value(master, 'stop_card_chance', 0.35)) {
      const back = take((c) => c.kind === 'stop', true);
      if (back) hand.push(back);
    }
    const stepCard = take((c) => c.follow_up === true && chained(c));
    if (stepCard) hand.push(stepCard);
    const pinned = take((c) => c.follow_up === true);
    if (pinned) hand.push(pinned);
    if (!this.h_state(state) && hand.length < size) {
      const move = take((c) => c.kind === 'move');
      if (move) hand.push(move);
    }

    const kindCount = (k) => hand.filter((c) => c.kind === k).length;
    const fill = (allowPrev = false) => {
      while (hand.length < size) {
        const moves = kindCount('move');
        const asks = kindCount('ask');
        const card = take((c) => {
          if (c.kind === 'special' || c.kind === 'extend' || c.kind === 'stop') return false;
          if (c.kind === 'move' && moves >= 2) return false;
          if (c.kind === 'ask' && asks >= 2) return false;
          return true;
        }, allowPrev);
        if (!card) break;
        hand.push(card);
      }
    };

    fill(false);
    if (previousHand && hand.length < size) fill(true);
    if (hand.length === 0) {
      pool = this.pool(s, master, true);
      fill(true);
      for (const card of hand) {
        s.card_cooldowns = (s.card_cooldowns || []).filter((r) => r.card_id !== card.id);
      }
    }

    const finish = this.finish_card(s, master);
    const rate = finish ? this.finish_rate(s, master) : 0;
    if (finish && rate > 0) {
      for (let i = 0; i < hand.length; i++) {
        if (hand[i].kind !== 'stop' && !hand[i].follow_up && rng() * 100 < rate) hand[i] = finish;
      }
    }

    const freeSlot = () => {
      if (hand.length < size) return null;
      let slots = [];
      hand.forEach((c, idx) => {
        if (c.kind !== 'stop' && c.kind !== 'move' && !c.follow_up && !c.climax && c.kind !== 'special' && c.kind !== 'extend') slots.push(idx);
      });
      if (slots.length === 0) {
        hand.forEach((c, idx) => {
          if (c.kind !== 'stop' && !c.follow_up && !c.climax && c.kind !== 'special' && c.kind !== 'extend') slots.push(idx);
        });
      }
      if (slots.length === 0) return -1;
      return slots[Math.floor(rng() * slots.length)];
    };

    const goldId = this.gold_card(master, s.visit_character);
    const gold = goldId ? master.Cards[goldId] : null;
    if (gold && this.knows_janken(s) && !s.gold_drawn && (s.guaranteed || 0) === 0 && s.turns >= 2 && !this.card_reason(s, master, gold)) {
      if (rng() < 0.07 + 0.05 * lv) {
        const slot = freeSlot();
        if (slot == null) hand.push(gold);
        else if (slot >= 0) hand[slot] = gold;
        s.gold_drawn = true;
      }
    }

    const extend = this.extend_card(master);
    if (extend && this.extend_ready(s, master) && rng() < Life.value(master, 'extend_card_chance', 0.3)) {
      const slot = freeSlot();
      if (slot == null) hand.push(extend);
      else if (slot >= 0) hand[slot] = extend;
    }

    let stop = null;
    const rest = [];
    for (const c of hand) {
      if (c.kind === 'stop' && !stop) stop = c;
      else rest.push(c);
    }
    for (let i = rest.length - 1; i >= 1; i--) {
      const j = Math.floor(rng() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    if (stop) rest.push(stop);

    s.hand = [];
    s.card_recent = s.card_recent || [];
    for (const c of rest) {
      s.hand.push(c.id);
      if (!s.card_recent.includes(c.id)) s.card_recent.push(c.id);
    }
    while (s.card_recent.length > 12) s.card_recent.shift();
    s.hand_epoch = (s.hand_epoch || 0) + 1;
    return rest;
  },

  hand_cards(s, master) {
    const ev = Restroom.hand_cards(s, master);
    if (ev) return ev;
    return (s.hand || []).map((id) => master.Cards[id]).filter(Boolean);
  },

  preview_gains(s, master, card) {
    if (card.kind === 'event') return { affection: 0, arousal: 0, comfort: 0, ecstasy: 0, decay: 1, ejac: 0 };
    const fx = this.effects(s, master, card, 1);
    const record = Rules.character(s, s.visit_character);
    const word = card.moment_id === 'word_like' || card.moment_id === 'word_love' || card.moment_id === 'word_cute';
    if (word && Rules.has(s.visit_words || [], card.moment_id)) {
      fx.arousal *= 0.5;
      fx.affection *= 0.5;
    }
    let arousal = fx.arousal;
    if (fx.cap > 0) {
      arousal = (record.excitement || 0) >= 100 ? 0 : Math.min(arousal, Math.max(0, fx.cap - (record.excitement || 0)));
    }
    return {
      affection: Math.floor(fx.affection + 1e-9),
      arousal,
      comfort: fx.comfort,
      ecstasy: fx.ecstasy,
      decay: fx.decay,
      ejac: fx.ejac || 0,
    };
  },

  chance(s, master, card) {
    if (card.kind === 'event') return card.base_chance;
    if ((s.guaranteed || 0) > 0) return 100;
    const record = Rules.character(s, s.visit_character);
    const penalty = Life.spirit_penalty(s);
    const comfort = clamp(s.comfort || 0, 0, 100) / 100;
    if (Rules.has(card.action_ids || [], 'contact')) {
      const affection = clamp(record.affection / 200, 0, 1);
      return clamp(
        Math.floor(
          Life.value(master, 'contact_chance', 30) +
            Life.value(master, 'contact_comfort', 25) * comfort +
            5 * this.openness(record) +
            10 * affection -
            penalty +
            Life.conversation_bonus(s)
        ),
        5,
        70
      );
    }
    const state = this.state(s, master);
    const [sort, sortId] = this.sort(master, card, state);
    if (!sort || sortId === 'sure' || sortId === 'chain') return 100;
    const bond = this.bond(s, master);
    const a = this.openness(record);
    let x =
      sort.chance_base +
      this.card_weight(master, card, sortId) +
      sort.chance_bond * bond +
      sort.chance_comfort * comfort +
      sort.chance_arousal * a +
      sort.chance_bond_arousal * bond * a;
    if (sortId === 'insertion' && joined(state)) x += Life.value(master, 'h_switch_penalty', -0.7);
    let p = 100 / (1 + Math.exp(-x));
    if (this.TALK_SORT[sortId]) {
      p += Rules.books_read(s, Rules.TALK_BOOKS) * Life.value(master, 'book_talk_chance', 1) + Life.conversation_bonus(s) - penalty;
    } else {
      p += Rules.books_read(s, Rules.H_BOOKS) * Life.value(master, 'book_h_chance', 1);
      if (sortId === 'hug' || sortId === 'kiss' || sortId === 'deep_kiss') p -= penalty;
    }
    return clamp(Math.floor(p), sort.chance_min, sort.chance_max);
  },

  has_lines(master, characterId, cardId, outcome) {
    for (const row of Object.values(master.CardLines || {})) {
      if (row.character_id === characterId && row.card_id === cardId && row.outcome === outcome) return true;
    }
    return false;
  },

  steps(master, record, card, outcome, level, count, s) {
    for (const tier of FALLBACK[outcome] || [outcome]) {
      const rows = [];
      for (const row of Object.values(master.CardLines || {})) {
        if (row.character_id === record.character_id && row.card_id === card.id && row.outcome === tier) {
          let ok = true;
          for (const flag of row.require_flags || []) {
            const held = s ? this.flag_held(s, record, flag) : Rules.has_flag(record, flag);
            if (!held) {
              ok = false;
              break;
            }
          }
          if (ok) rows.push(row);
        }
      }
      if (rows.length > 0) {
        let best = null;
        let lowest = null;
        for (const r of rows) {
          if (r.level <= level && (best === null || r.level > best)) best = r.level;
          if (lowest === null || r.level < lowest) lowest = r.level;
        }
        const chosenLv = best != null ? best : lowest;
        let most = 0;
        for (const r of rows) if (r.level === chosenLv) most = Math.max(most, (r.require_flags || []).length);
        const lvRows = rows.filter((r) => r.level === chosenLv && (r.require_flags || []).length === most);

        const byVar = new Map();
        for (const r of lvRows) {
          if (!byVar.has(r.variant)) byVar.set(r.variant, []);
          byVar.get(r.variant).push(r);
        }
        const nums = Array.from(byVar.keys()).sort((a, b) => a - b);
        if (nums.length > 0) {
          const chosenVar = byVar.get(nums[count % nums.length]).sort((a, b) => a.step - b.step);
          return chosenVar.map((r) => ({
            id: r.id,
            text: r.text,
            speaker: r.speaker,
            voice: r.voice,
            voice_text: r.voice_text,
            before_undress: r.before_undress,
          }));
        }
      }
    }
    return [];
  },

  ordinary(master, card) {
    if (card.kind !== 'talk' && card.kind !== 'ask') return false;
    if (card.system_action || (card.action_ids && card.action_ids.length > 0) || card.moment_id) return false;
    for (const f of card.grant_flags || []) if (CONFIRMED[f]) return false;
    if (!card.state_ids || card.state_ids.length !== 1 || card.state_ids[0] !== 'idle') return false;
    for (const id of card.topic_ids || []) if (master.Topics[id] && master.Topics[id].group === 'lewd') return false;
    return true;
  },

  her_turns(s, master, trigger) {
    const record = Rules.character(s, s.visit_character);
    const order = Rules.relationship(master, record).order;
    const rows = [];
    for (const turn of Object.values(master.HerTurns || {})) {
      if (turn.trigger !== trigger || turn.character_id !== s.visit_character) continue;
      const low = turn.min_relationship_id ? master.Relationships[turn.min_relationship_id] : null;
      const high = turn.max_relationship_id ? master.Relationships[turn.max_relationship_id] : null;
      if ((low && order < low.order) || (high && order > high.order)) continue;
      let ok = true;
      for (const f of turn.require_flags || []) if (!this.flag_held(s, record, f)) ok = false;
      for (const f of turn.forbid_flags || []) if (this.flag_held(s, record, f)) ok = false;
      if (turn.once && Rules.has(record.her_turns_seen || [], turn.id)) ok = false;
      if (ok) rows.push(turn);
    }
    return rows.sort((a, b) => a.order - b.order);
  },

  her_turn_steps(s, master, turn) {
    if (turn.moment_id) {
      const record = Rules.character(s, s.visit_character);
      let ids = [turn.moment_id];
      if (turn.moment_id === 'extend_offer' && Rules.arousal_stage(record) >= Life.value(master, 'extend_offer_horny', 3)) {
        ids = ['extend_offer_horny', 'extend_offer'];
      }
      return Rules.first_moment_steps(s, master, ids);
    }
    return Object.values(master.HerTurnLines || {})
      .filter((r) => r.her_turn_id === turn.id)
      .sort((a, b) => a.step - b.step)
      .map((r) => ({ id: r.id, text: r.text, speaker: r.speaker, voice: r.voice, voice_text: r.voice_text }));
  },

  begin_her_turn(s, master, turn) {
    const record = Rules.character(s, s.visit_character);
    record.her_turns_seen = record.her_turns_seen || [];
    if (!record.her_turns_seen.includes(turn.id)) record.her_turns_seen.push(turn.id);
    let reveals = [];
    if (turn.form === 'choice') {
      s.pending_her_turn_id = turn.id;
    } else {
      reveals = this._apply_her_turn(s, master, turn, record);
    }
    return { turn, steps: this.her_turn_steps(s, master, turn), reveals };
  },

  _apply_her_turn(s, master, turn, record) {
    const gain = Rules.affection_gain(master, record, Math.floor(turn.affection_gain || 0));
    record.affection += gain;
    Rules.arouse(record, Life.arousal_gain(s, turn.heat_gain || 0));
    Rules.add_comfort(s, Life.value(master, 'her_turn_comfort', 6));
    this._apply_flags(s, record, turn.grant_flags);
    return this._apply_reveals(record, turn);
  },

  _apply_reveals(record, row) {
    const labels = [];
    record.revealed = record.revealed || [];
    for (const id of row.reveal_profile_ids || []) {
      if (!record.revealed.includes(id)) {
        record.revealed.push(id);
        labels.push(id);
      }
    }
    return labels;
  },

  _apply_flags(s, record, flags) {
    const added = [];
    record.flags = record.flags || [];
    s.visit_flags = s.visit_flags || [];
    for (const flag of flags || []) {
      const list = is_visit_flag(flag) ? s.visit_flags : record.flags;
      if (!list.includes(flag)) {
        list.push(flag);
        added.push(flag);
      }
    }
    return added;
  },

  pick_her_turn(s, master, roll, pick) {
    if (s.turns <= 0 || s.visit_closing || s.pending_her_turn_id || s.janken_pending || this.endless(s)) return null;
    if (this.state(s, master).id !== 'idle') return null;
    const record = Rules.character(s, s.visit_character);
    const [val, span] = Rules.bond_progress(master, record);
    if (span > 0 && val >= span * 0.5) {
      const due = this.her_turns(s, master, 'milestone');
      if (due[0]) return due[0];
    }
    const full = (s.comfort || 0) >= 100;
    if ((s.visit_her_turns || 0) >= Life.value(master, 'her_turn_max', 2) + (full ? 1 : 0)) return null;
    const chance = Life.value(master, 'her_turn_chance', 0.18) * (full ? Life.value(master, 'comfort_full_her_turn', 2) : 1);
    if (roll >= chance) return null;
    const cands = this.her_turns(s, master, 'random');
    let total = 0;
    const weights = cands.map((t) => {
      const w = Rules.has(record.her_turns_seen || [], t.id) ? 0.3 : 1;
      total += w;
      return w;
    });
    if (total <= 0) return null;
    let at = clamp(pick, 0, 0.999999) * total;
    for (let i = 0; i < cands.length; i++) {
      at -= weights[i];
      if (at < 0) {
        s.visit_her_turns = (s.visit_her_turns || 0) + 1;
        return cands[i];
      }
    }
    return null;
  },

  propose(s, master) {
    const record = Rules.character(s, s.visit_character);
    const turn = this.her_turns(s, master, 'proposal')[0];
    let steps = [];
    if (turn) steps = this.begin_her_turn(s, master, turn).steps;
    Rules.grant_flag(record, 'proposed');
    if (steps.length === 0) {
      steps = [{ id: 'proposal_fallback', text: master.lang === 'ja' ? '……はい。喜んで。' : '……嗯，我愿意。♡' }];
    }
    return { turn, steps };
  },

  farewell_request(s, master) {
    const record = Rules.character(s, s.visit_character);
    if (!Rules.has_flag(record, 'proposed') || Rules.has_flag(record, 'baby_made')) return null;
    if (s.pending_her_turn_id || this.endless(s)) return null;
    const first = this.her_turns(s, master, 'ring_farewell')[0];
    const again = this.her_turns(s, master, 'ring_farewell_again')[0];
    return Rules.has_flag(record, 'ring_asked') ? again || first : first || again;
  },

  begin_request(s, master) {
    const turn = this.farewell_request(s, master);
    if (!turn) return null;
    Rules.grant_flag(Rules.character(s, s.visit_character), 'ring_asked');
    const her = this.begin_her_turn(s, master, turn);
    this.deal(s, master);
    return her;
  },

  orgasm(s, master, record, state, count, withHim) {
    const t = tr(master);
    const cast = master.Characters[s.visit_character];
    const name = cast ? cast.name : '彼女';
    s.climax_count = (s.climax_count || 0) + 1;
    s.h_chain = (s.h_chain || 0) + 1;
    s.h_chain_best = Math.max(s.h_chain_best || 0, s.h_chain);
    record.broken = true;
    record.excitement = 100;
    record.muramura = 100;
    record.ecstasy = Life.value(master, 'orgasm_ecstasy_after', 30);
    const squirt = !withHim && state.id === 'masturbate' && (record.bladder || 0) >= Life.value(master, 'squirt_bladder', 80);
    if (squirt) {
      s.h_squirts = (s.h_squirts || 0) + 1;
      record.bladder = 0;
    }
    const info = {
      count: s.climax_count,
      chain: s.h_chain,
      squirt,
      state: state.id,
      with_him: withHim,
      best: Math.max(record.best_chain || 0, s.h_best_chain || 0),
    };
    let steps = [];
    if (!withHim) {
      if (squirt) steps = Rules.moment_steps(s, master, 'climax_squirt', count);
      if (steps.length === 0 && state.id === 'masturbate') {
        const own = Object.values(master.Cards || {}).find(
          (c) => c.climax && this.card_applies(c, s.visit_character) && Rules.has(c.state_ids, state.id)
        );
        if (own) steps = this.steps(master, record, own, 'success', 4, count, s);
        if (squirt && steps.length > 0) steps.push(t.standin_squirt(name)[1]);
      }
      if (steps.length === 0) {
        steps = Rules.first_moment_steps(s, master, info.chain >= 2 ? ['climax_chain', 'climax_her'] : ['climax_her'], count);
      }
      if (steps.length === 0) {
        steps = squirt ? t.standin_squirt(name) : info.chain >= 2 ? t.standin_chain(name) : t.standin_her(name);
      }
    }
    const out = steps.map((st, idx) => (idx === 0 ? { ...st, orgasm: info } : { ...st }));
    return [info, out];
  },

  play_reason(s, master, cardId) {
    const t = tr(master);
    if (Restroom.phase(s) !== '') return Restroom.play_reason(s, master, cardId);
    const card = master.Cards[cardId];
    if (card && card.kind === 'event') return t.err_not_for_cast;
    if (s.pending_cheki_id) return t.err_take_cheki_first;
    if (s.janken_pending) return t.err_janken_first;
    const answering = card != null && card.kind === 'reply' && card.her_turn_id === (s.pending_her_turn_id || '');
    if (!s.visit_active || s.visit_closing || (s.turns <= 0 && !answering)) return t.err_time_over;
    if (!Rules.has(s.hand || [], cardId) || !card) return t.err_not_for_cast;
    if (card.kind === 'special') return null;
    if (card.kind === 'extend') return this.endless(s) ? t.err_endless_now : Rules.extension_reason(s, master);
    if (card.system_action === 'extend') return Rules.extension_reason(s, master, true);
    if (!answering && card.kind !== 'stop') return Life.action_reason(s, master);
    return null;
  },

  _replace_in_hand(s, master, cardId) {
    s.hand = (s.hand || []).filter((id) => id !== cardId);
    if (s.hand.length < this.hand_size(s)) {
      let filler = null;
      for (const entry of this.pool(s, master)) {
        if (!s.hand.includes(entry.card.id) && entry.card.kind !== 'stop' && entry.card.kind !== 'special') {
          if (!filler || entry.weight > filler.weight) filler = entry;
        }
      }
      if (filler) {
        const insertAt = Math.max(0, s.hand.length - 1);
        s.hand.splice(insertAt, 0, filler.card.id);
      }
    }
    s.hand_epoch = (s.hand_epoch || 0) + 1;
  },

  joined(s, master) {
    return s.visit_active && joined(this.state(s, master));
  },

  play(s, master, cardId, roll = Math.random(), herRoll = Math.random(), herPick = Math.random(), luck = null) {
    const t = tr(master);
    const reason = this.play_reason(s, master, cardId);
    if (reason) return { error: reason };
    const card = master.Cards[cardId];
    if (card.kind === 'event') return Restroom.play(s, master, card, roll);

    const record = Rules.character(s, s.visit_character);
    const state = this.state(s, master);
    this.settle_arousal(record, state);
    Rules.note_peak(s, record);
    const level = this.level(record, state);

    if (card.kind === 'special') {
      s.janken_pending = true;
      return {
        card,
        janken: true,
        level,
        chance: 100,
        success: true,
        outcome: 'success',
        steps: [],
        gain: 0,
        heat_gain: 0,
        muramura_gain: 0,
        ecstasy_gain: 0,
        reveals: [],
        flags: [],
      };
    }

    if (card.kind === 'extend') {
      const why = Rules.extend(s, master);
      if (why) return { error: why };
      this._replace_in_hand(s, master, card.id);
      return {
        card,
        extended: true,
        level,
        chance: 100,
        success: true,
        outcome: 'success',
        steps: Rules.moment_steps(s, master, 'extend'),
        gain: 0,
        heat_gain: 0,
        muramura_gain: 0,
        ecstasy_gain: 0,
        reveals: [],
        flags: [],
      };
    }

    const beforeDoki = record.excitement || 0;
    const beforeMura = record.muramura || 0;
    const beforeEcstasy = record.ecstasy || 0;
    const beforeComfort = s.comfort || 0;
    const beforeBladder = record.bladder || 0;
    const beforeEjac = s.h_ejac || 0;

    const chance = this.chance(s, master, card);
    const guaranteed = (s.guaranteed || 0) > 0;
    const odds = Rules.rolled_chance(master, chance);
    const r = roll * 100;
    let outcome = 'failure';
    if (r < odds) {
      outcome = chance < 100 && r < odds * 0.2 && !guaranteed ? 'great' : 'success';
    } else if (this.has_lines(master, record.character_id, card.id, 'partial') && r < odds + (100 - odds) * 0.45) {
      outcome = 'partial';
    }
    if (guaranteed) s.guaranteed -= 1;

    const success = outcome === 'success' || outcome === 'great';
    const scale = outcome === 'great' ? 1.4 : outcome === 'partial' ? 0.4 : success ? 1 : 0;
    const playedEffects = scale > 0 ? this.effects(s, master, card, scale) : null;

    const answered = card.kind === 'reply' ? (master.HerTurns || {})[card.her_turn_id] : null;
    const isReq = answered != null && (answered.trigger === 'ring_farewell' || answered.trigger === 'ring_farewell_again');
    if (!(answered && (answered.trigger === 'time_up' || isReq)) && !this.endless(s)) {
      s.turns -= 1;
      s.minute += Life.value(master, 'action_minutes', 10);
      Life.spend_action(s, master);
    }

    s.visit_actions += 1;
    s.visit_cards_played = (s.visit_cards_played || 0) + 1;
    s.last_action = 'card:' + card.id;
    const count = this.card_count(record, card.id);
    bump_count(record, card.id);
    set_cooldown(s, card.id, Math.max(1, card.cooldown || 3));

    const topicScale = success ? 1 : outcome === 'partial' ? 0.7 : 0.5;
    const topicEffects = card.topic_effects || {};
    if (Object.keys(topicEffects).length > 0) {
      for (const [tid, amt] of Object.entries(topicEffects)) this.add_heat(s, tid, amt * topicScale);
    } else {
      for (const tid of card.topic_ids || []) this.add_heat(s, tid, 15 * topicScale);
    }

    let gain = 0;
    let appeal = 0;
    let reveals = [];
    let flags = [];
    const bookBonus = [];
    const word = card.moment_id === 'word_like' || card.moment_id === 'word_love' || card.moment_id === 'word_cute';
    const wordRepeat = word && Rules.has(s.visit_words || [], card.moment_id);
    const romantic = card.next_state === 'hug' || card.next_state === 'kiss' || card.next_state === 'deep_kiss';
    const sortId = this.sort_id(master, card, state);
    let decay = 1;
    const finishing = card.climax === true && Boolean(state.finish);

    const addH = (ecs, ej, bld) => {
      record.ecstasy = clamp((record.ecstasy || 0) + ecs, 0, 100);
      s.h_ejac = clamp((s.h_ejac || 0) + ej, 0, 100);
      record.bladder = clamp((record.bladder || 0) + bld, 0, 100);
    };
    const bumpStreak = (key) => {
      if (!key) return;
      if (key === (s.streak_key || '')) s.streak_count = (s.streak_count || 0) + 1;
      else {
        s.streak_key = key;
        s.streak_count = 1;
      }
    };

    if (scale > 0 && !finishing) {
      const fx = playedEffects;
      if (wordRepeat) {
        fx.arousal *= 0.5;
        fx.affection *= 0.5;
      }
      const target = success ? master.States[card.next_state || ''] : null;
      if (target) this.settle_arousal(record, target);
      decay = fx.decay;
      const eased = Rules.add_comfort(s, fx.comfort);
      let arousal = fx.arousal;
      if (fx.cap > 0) arousal = (record.excitement || 0) >= 100 ? 0 : Math.min(arousal, Math.max(0, fx.cap - (record.excitement || 0)));
      const [dokiUp, muraUp] = Rules.arouse(record, arousal);
      addH(fx.ecstasy, fx.ejac, fx.bladder);
      appeal = Math.floor(fx.affection + 1e-9);
      gain = Rules.affection_gain(master, record, appeal);
      record.affection += gain;

      if (success) {
        const lucky = (id, fb) => (luck != null ? luck : Math.random()) < Life.value(master, id, fb);
        const talkSort = this.TALK_SORT[sortId] === true;
        const hSort = !talkSort && sortId !== 'sure' && sortId !== 'chain';
        if (talkSort && eased > 0 && Rules.book(s, 'comfort_luck_book') && lucky('book_luck_comfort', 0.5)) {
          const more = Rules.add_comfort(s, Life.value(master, 'book_luck_comfort_amount', 2));
          if (more > 0) bookBonus.push(`安心 +${Math.round(more)}`);
        }
        if (hSort && (dokiUp > 0 || muraUp > 0) && Rules.book(s, 'h_arousal_book') && lucky('book_luck_arousal', 0.5)) {
          const [d, m] = Rules.arouse(record, Life.value(master, 'book_luck_arousal_amount', 2));
          if (d + m > 0) bookBonus.push(`+${Math.round(d + m)}`);
        }
        if (hSort && Rules.book(s, 'h_affection_book') && lucky('book_luck_affection', 0.3)) {
          const more = Rules.affection_gain(master, record, 1);
          if (more > 0) {
            record.affection += more;
            gain += more;
            bookBonus.push('好感度 +1');
          }
        }
      }
      bumpStreak(this.streak_key(master, card, state, sortId));
      if (ROMANCE_MOVE[sortId]) {
        s.visit_action_history = s.visit_action_history || [];
        s.visit_action_history.push('romance:' + sortId);
      }
    } else if (!finishing) {
      const [ease, cool] = this.refusal(s, master, card);
      Rules.add_comfort(s, ease);
      Rules.arouse(record, cool);
      if (romantic) {
        gain = -Math.min(3, record.affection);
        record.affection += gain;
      }
      if (this.h_state(state)) {
        const key = 's:' + state.id;
        const [tEcs, tEj, tBld] = this.turn_share(s, master, state, this.streak_scale(s, key));
        addH(tEcs, tEj, tBld);
        bumpStreak(key);
      }
    }

    let nextState = null;
    let climax = false;
    let creampie = false;
    let finish = null;

    if (success) {
      s.visit_successes += 1;
      if (word) {
        s.visit_words = s.visit_words || [];
        if (!s.visit_words.includes(card.moment_id)) s.visit_words.push(card.moment_id);
      }
      reveals = this._apply_reveals(record, card);
      if (reveals.length > 0) {
        const told = Rules.affection_gain(master, record, reveals.length * Life.value(master, 'reveal_affection', 3));
        record.affection += told;
        gain += told;
        appeal += reveals.length * Life.value(master, 'reveal_affection', 3);
      }

      const insideJoin = card.climax === true && this.CREAMPIE_STATES.includes(state.id);
      const rawGrants = (card.grant_flags || []).filter((f) => f !== this.INSIDE_FLAG || insideJoin);
      if (insideJoin && !rawGrants.includes(this.INSIDE_FLAG)) rawGrants.push(this.INSIDE_FLAG);
      flags = this._apply_flags(s, record, rawGrants);

      if (card.once) {
        record.card_done = record.card_done || [];
        if (!record.card_done.includes(card.id)) record.card_done.push(card.id);
      }
      if (!record.learned_topics.includes(card.id)) record.learned_topics.push(card.id);
      for (const aid of card.action_ids || []) {
        const act = master.Actions[aid];
        if (act) {
          if (!record.learned_topics.includes(aid)) record.learned_topics.push(aid);
          if (aid === 'contact' && !record.contact) {
            record.contact = true;
            record.contact_day = s.day;
            s.last_message_day = s.day;
          }
        }
      }

      if (finishing) {
        climax = true;
        let kind = state.finish || '';
        if (kind === 'face' && roll < this.mouth_chance(s, master)) kind = 'mouth';
        finish = { kind, name: t.finish_names[kind] || '射精', ejaculations: 0, chain: 0, together: null };
        s.h_finishes = s.h_finishes || [];
        s.h_finishes.push(kind);
        finish.ejaculations = s.h_finishes.length;
        this._apply_flags(s, record, ['visit:ejaculated']);
        if (kind === 'inside') {
          this._apply_flags(s, record, ['visit:inside']);
          creampie = this.endless(s);
          finish.together = this.orgasm(s, master, record, state, count, true)[0];
        }
        finish.chain = s.h_chain || 0;
        s.h_ejac = 0;
        s.h_chain = 0;
        const back = master.States[state.return_state_id || ''] || master.States.nude_idle;
        s.visit_state_id = back.id;
        nextState = back;
      } else if (card.next_state && master.States[card.next_state]) {
        if (card.next_state !== s.visit_state_id) s.visit_words = [];
        s.visit_state_id = card.next_state;
        nextState = master.States[card.next_state];
      }

      if (nextState) {
        s.streak_key = 's:' + nextState.id;
        s.streak_count = 0;
        s.visit_flags = (s.visit_flags || []).filter((f) => f !== 'visit:return_ready');
      }
      if (state.kind === 'sex' || (nextState && nextState.kind === 'sex')) {
        this._apply_flags(s, record, ['visit:h_played']);
      }
    }

    let steps = this.steps(master, record, card, outcome, level, count, s);
    if (outcome === 'failure' && this.ordinary(master, card)) {
      const fb = Rules.moment_steps(s, master, (s.spirit ?? 85) < 60 ? 'conversation_tired' : 'conversation_missed', count);
      if (fb.length > 0) steps = fb;
    } else if (outcome === 'failure' && !card.follow_up && !card.once && card.kind !== 'reply') {
      let fm = null;
      if (card.kind === 'move') {
        if (card.next_state === 'nude_idle') fm = 'failure_undress';
        else if (['m_open', 'doggy', 'nude_m_open', 'nude_doggy', 'missionary', 'doggy_sex', 'cowgirl'].includes(card.next_state))
          fm = 'failure_position';
      } else if (card.kind === 'touch') fm = 'failure_touch';
      else if (card.kind === 'talk' || card.kind === 'ask') {
        for (const tid of card.topic_ids || []) {
          if (master.Topics[tid] && master.Topics[tid].group === 'lewd') fm = 'failure_h_request';
        }
      }
      if (fm) {
        const fb = Rules.moment_steps(s, master, fm, count);
        if (fb.length > 0) steps = fb;
      }
    }

    if (card.moment_id && success) {
      const ans = Rules.moment_steps(s, master, card.moment_id, count);
      if (ans.length > 0) steps = ans;
    }
    if (finish && finish.kind === 'face') {
      const face = Rules.moment_steps(s, master, 'finish_facial', count);
      const cast = master.Characters[s.visit_character];
      steps = face.length > 0 ? face : t.standin_face(cast ? cast.name : '彼女');
    }
    if (finish && steps.length > 0) steps = [{ ...steps[0], finish }, ...steps.slice(1)];

    let orgasm = null;
    const here = this.state(s, master);
    const peakEcstasy = record.ecstasy || 0;
    const peakBladder = record.bladder || 0;
    if (!finishing && this.h_state(here) && (record.ecstasy || 0) >= this.CLIMAX_ECSTASY) {
      const [info, lines] = this.orgasm(s, master, record, here, count, false);
      orgasm = info;
      steps.push(...lines);
    }

    let herReturned = false;
    if (
      !nextState &&
      !orgasm &&
      !this.endless(s) &&
      s.turns > 0 &&
      state.return_state_id &&
      (card.kind === 'talk' || card.kind === 'ask' || card.kind === 'touch') &&
      !card.follow_up &&
      !card.once
    ) {
      if (Rules.flag(s, 'visit:return_ready')) {
        const returning = Rules.moment_steps(s, master, this.return_moment(state), count);
        const rChance = this.return_chance(s, master, record, state);
        if (returning.length > 0 && herRoll < rChance) {
          const back = master.States[state.return_state_id];
          if (back) {
            s.visit_state_id = back.id;
            nextState = back;
            herReturned = true;
            s.visit_flags = (s.visit_flags || []).filter((f) => f !== 'visit:return_ready');
            if (success) steps.push(...returning);
            else steps = returning;
          }
        }
      } else {
        this._apply_flags(s, record, ['visit:return_ready']);
      }
    }

    s.visit_action_history = s.visit_action_history || [];
    s.visit_action_history.push('card:' + card.id);

    let heldFirst = false;
    if (s.turns <= 0 && !s.visit_closing && !creampie && joined(this.state(s, master))) {
      s.turns = 1;
      if (!Rules.flag(s, 'visit:time_held')) {
        s.visit_flags.push('visit:time_held');
        heldFirst = true;
      }
    }

    let her = null;
    if (creampie) {
      s.visit_flags = (s.visit_flags || []).filter((f) => f !== this.ENDLESS);
      Rules.grant_flag(record, 'baby_made');
      Rules.grant_flag(record, 'epilogue_due');
      const last = this.her_turns(s, master, 'creampie')[0];
      if (last) her = this.begin_her_turn(s, master, last);
      s.turns = 0;
      s.visit_closing = true;
    } else if (answered) {
      s.pending_her_turn_id = '';
      reveals.push(...this._apply_her_turn(s, master, answered, record));
      if (card.system_action === 'extend') {
        const price = Rules.extension_price(s, master);
        s.money -= price;
        s.visit_spent += price;
        s.turns += Life.value(master, 'extension_turns', 4);
        s.extended = true;
        s.extensions = (s.extensions || 0) + 1;
        if (steps.length === 0) steps = Rules.moment_steps(s, master, 'extend');
      } else if (card.system_action === 'leave') {
        s.visit_closing = true;
      } else if (card.system_action === 'endless') {
        s.visit_flags.push(this.ENDLESS);
        record.excitement = 100;
        record.muramura = 100;
        s.turns = Math.max(s.turns, 1);
        s.visit_closing = false;
      } else if (card.system_action === 'wait') {
        s.visit_flags.push('visit:farewell_said');
        s.visit_closing = true;
      }
    } else if (s.turns <= 0 && !s.visit_closing && this.farewell_request(s, master)) {
      her = this.begin_request(s, master);
    } else if (s.turns <= 0 && !s.visit_closing && !Rules.extension_reason(s, master, true)) {
      const offer = this.her_turns(s, master, 'time_up')[0];
      if (offer && herRoll < Life.value(master, 'extend_offer_chance', 0.45)) her = this.begin_her_turn(s, master, offer);
    } else if (!herReturned) {
      const turn = this.pick_her_turn(s, master, herRoll, herPick);
      if (turn) her = this.begin_her_turn(s, master, turn);
    }

    if (her) {
      for (const st of her.steps) steps.push({ ...st, event: true });
      reveals.push(...her.reveals);
    }

    const afterState = this.state(s, master);
    this.settle_arousal(record, afterState);
    const levelAfter = this.level(record, afterState);
    const heatGain = record.excitement - beforeDoki;
    const muraGain = record.muramura - beforeMura;
    const ecstasyGain = orgasm ? peakEcstasy - beforeEcstasy : finishing ? 0 : (record.ecstasy || 0) - beforeEcstasy;
    const waterGain = Math.max(0, peakBladder - beforeBladder);
    const ejacGain = finishing ? 0 : (s.h_ejac || 0) - beforeEjac;
    const comfortGain = (s.comfort || 0) - beforeComfort;
    Rules.note_peak(s, record);

    const restroom = (record.bladder || 0) >= 100 && afterState.kind === 'clothed' && !s.visit_closing && s.turns > 0;
    if (restroom) record.bladder = 0;

    tick_cooldowns(s);
    this.decay_heat(s);
    if (s.visit_closing) s.hand = [];
    else if (s.turns > 0 || s.pending_her_turn_id) this.deal(s, master);
    else s.hand = [];

    let lewd = card.kind === 'touch' || heatGain > 0 || muraGain > 0;
    for (const id of card.topic_ids || []) if (master.Topics[id] && master.Topics[id].group === 'lewd') lewd = true;
    const take = success && !finishing && card.video ? card.video : null;

    return {
      card,
      success,
      outcome,
      chance,
      guaranteed,
      gain,
      appeal,
      lewd,
      take,
      heat_gain: heatGain,
      muramura_gain: muraGain,
      ecstasy_gain: ecstasyGain,
      comfort_gain: comfortGain,
      decay,
      sort: sortId,
      water_gain: waterGain,
      restroom,
      ejac: s.h_ejac || 0,
      ejac_gain: ejacGain,
      finish,
      orgasm,
      time_held: heldFirst,
      book_bonus: bookBonus,
      reveals,
      flags,
      state: nextState,
      climax,
      creampie,
      level,
      level_after: levelAfter,
      steps,
      her_turn: her ? her.turn : null,
    };
  },

  janken(s, master, choice, roll = Math.random()) {
    const t = tr(master);
    if (!s.janken_pending) return { error: t.err_janken_first };
    const hands = ['rock', 'scissors', 'paper'];
    if (!hands.includes(choice)) return { error: t.err_janken_first };
    const hers = hands[Math.floor(clamp(roll, 0, 0.999999) * 3)];
    const beats = { rock: 'scissors', scissors: 'paper', paper: 'rock' };
    const outcome = hers === choice ? 'partial' : beats[choice] === hers ? 'success' : 'failure';
    const record = Rules.character(s, s.visit_character);
    const goldId = this.gold_card(master, s.visit_character) || '';
    const card = master.Cards[goldId];
    const level = this.level(record, this.state(s, master));
    const steps = card ? this.steps(master, record, card, outcome, level, this.card_count(record, goldId), s) : [];
    if (outcome === 'partial') {
      return { draw: true, choice, hers, outcome, steps, card, level };
    }
    s.janken_pending = false;
    if (card) bump_count(record, card.id);
    if (outcome === 'success') {
      s.guaranteed = 1;
      this._apply_flags(s, record, ['won_janken']);
    } else {
      Rules.arouse(record, Life.arousal_gain(s, 4));
    }
    this._replace_in_hand(s, master, goldId);
    return { win: outcome === 'success', choice, hers, outcome, steps, card, level };
  },

  rerolls(s) {
    let count = this.REROLLS;
    for (const id of this.REROLL_BOOKS) if (Rules.has(s.skills || [], id)) count += 1;
    return count;
  },
  rerolls_left(s) {
    return Math.max(0, this.rerolls(s) - (s.rerolls_used || 0));
  },
  reroll(s, master, rng = Math.random) {
    const t = tr(master);
    if (this.rerolls_left(s) <= 0) return t.err_reroll_none(this.rerolls(s) > 1);
    if (s.pending_her_turn_id) return t.err_her_turn_wait;
    if (s.janken_pending) return t.err_janken_first;
    if (!s.visit_active || s.turns <= 0 || s.visit_closing) return t.err_time_over;
    s.rerolls_used = (s.rerolls_used || 0) + 1;
    this.deal(s, master, rng, s.hand);
    return null;
  },

  enter_visit(s, master, rng = Math.random) {
    s.visit_state_id = 'idle';
    s.hand = [];
    s.hand_epoch = 0;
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
    s.pending_her_turn_id = '';
    s.visit_her_turns = 0;
    const record = Rules.character(s, s.visit_character);
    record.broken = false;
    s.level_peak = Rules.arousal_stage(record);
    if (s.visit_opening === 'first_visit') {
      const first = this.her_turns(s, master, 'first_visit')[0];
      if (first) {
        this.begin_her_turn(s, master, first);
        s.visit_opening = first.id;
      } else s.visit_opening = 'greeting';
    } else if ((record.line_angry || 0) > 0) {
      const turn =
        (record.line_angry >= 2 ? this.her_turns(s, master, 'line_cursed')[0] : null) ||
        this.her_turns(s, master, 'line_ignored')[0];
      Rules.settle_line(record);
      if (turn) {
        this.begin_her_turn(s, master, turn);
        s.visit_opening = turn.id;
      }
    }
    this.deal(s, master, rng);
  },

  opening_steps(s, master) {
    const turn = (master.HerTurns || {})[s.visit_opening || ''];
    if (turn) return this.her_turn_steps(s, master, turn);
    return Rules.visit_greeting(s, master);
  },
};
