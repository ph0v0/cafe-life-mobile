// 1:1 faithful port of scripts/achievements.luau (542 lines)
import { Rules, Trial, Life } from './core_rules.js';
import { tr } from './i18n_strings.js';

const INSERT = { missionary: true, doggy_sex: true, cowgirl: true };
const KISS = { kiss: true, deep_kiss: true, nude_deep_kiss: true };
const CLOTHED = { idle: true, hug: true, kiss: true, deep_kiss: true, breasts: true, m_open: true, doggy: true };
const MIDNIGHT = 1440;

function goal(master, id, def) {
  const row = master.Achievements && master.Achievements[id];
  return row && row.goal > 0 ? row.goal : def;
}

export const Achievements = {
  data(s) {
    if (!s.achievements || typeof s.achievements !== 'object') s.achievements = {};
    const a = s.achievements;
    for (const k of ['got', 'notice', 'unseen', 'rewards_seen', 'counts', 'daily', 'marks', 'today_shops', 'visit_states']) {
      if (!Array.isArray(a[k])) a[k] = [];
    }
    a.today_day = a.today_day || 0;
    return a;
  },
  got(s, id) {
    return this.data(s).got.some((r) => r.id === id);
  },
  count(s, master) {
    let n = 0;
    for (const g of this.data(s).got) {
      const row = master.Achievements && master.Achievements[g.id];
      if (row && !row.secret) n += 1;
    }
    return n;
  },
  total(master) {
    let n = 0;
    for (const row of Object.values(master.Achievements || {})) if (!row.secret) n += 1;
    return n;
  },
  counter(s, id) {
    const row = this.data(s).counts.find((r) => r.id === id);
    return row ? row.n : 0;
  },
  set_counter(s, id, n) {
    const a = this.data(s);
    const row = a.counts.find((r) => r.id === id);
    if (row) row.n = n;
    else a.counts.push({ id, n });
  },
  bump(s, id, n = 1) {
    const val = this.counter(s, id) + n;
    this.set_counter(s, id, val);
    return val;
  },
  bump_daily(s, id, n = 1) {
    const a = this.data(s);
    for (const row of a.daily) {
      if (row.id === id) {
        if (row.day !== s.day) {
          row.day = s.day;
          row.n = 0;
        }
        row.n += n;
        return row.n;
      }
    }
    a.daily.push({ id, n, day: s.day });
    return n;
  },
  mark(s, key) {
    const a = this.data(s);
    if (a.marks.includes(key)) return false;
    a.marks.push(key);
    return true;
  },
  marks_with(s, prefix) {
    return this.data(s).marks.filter((k) => k.startsWith(prefix)).length;
  },
  unlock(s, master, id, quiet = false) {
    if (this.got(s, id) || !(master.Achievements && master.Achievements[id])) return false;
    const a = this.data(s);
    a.got.push({ id, day: s.day || 0, minute: s.minute || 0 });
    a.unseen.push(id);
    if (!quiet) a.notice.push(id);
    return true;
  },
  pop_notice(s) {
    const a = this.data(s);
    return a.notice.length > 0 ? a.notice.shift() : null;
  },
  see_all(s) {
    this.data(s).unseen = [];
  },
  is_new(s, id) {
    return this.data(s).unseen.includes(id);
  },
  rows(master) {
    return Object.values(master.Achievements || {}).sort((a, b) => a.order - b.order);
  },
  groups(master, s) {
    const out = [];
    for (const g of tr(master).ach_groups) {
      const rows = this.rows(master).filter((row) =>
        g.id === 'secret' ? row.secret && this.got(s, row.id) : row.group === g.id && !row.secret
      );
      if (rows.length > 0) out.push({ id: g.id, label: g.label, rows });
    }
    return out;
  },
  rewards(master) {
    if (Trial.on) return [];
    return Object.values(master.AchievementRewards || {}).sort((a, b) => a.at - b.at);
  },

  note(s, master, event, info = {}) {
    const a = this.data(s);
    const before = a.got.length;
    const give = (id) => this.unlock(s, master, id);
    if (event === 'enter') {
      a.visit_states = [];
      give('debut');
      if (info.nominated) give('nominate');
      if (info.shop) {
        this.mark(s, 'shop:' + info.shop);
        if (a.today_day !== s.day) {
          a.today_day = s.day;
          a.today_shops = [];
        }
        if (!a.today_shops.includes(info.shop)) a.today_shops.push(info.shop);
        if (a.today_shops.length >= goal(master, 'bar_hop', 3)) give('bar_hop');
      }
    } else if (event === 'visit_end') {
      if ((info.spent || 0) >= goal(master, 'big_spender', 500000)) give('big_spender');
      if ((info.spent || 0) > 0) this.bump(s, 'spent', info.spent);
      if (info.epilogue) return a.got.length > before;
      const gain = info.gain || 0;
      if (gain >= goal(master, 'kami_taiou', 50)) give('kami_taiou');
      if (gain <= 0 && !info.capped) give('shio_taiou');
      if (info.first && info.order === 0 && (info.affection || 0) >= goal(master, 'love_at_first_sight', 70)) {
        give('love_at_first_sight');
      }
      const inserted = a.visit_states.some((st) => INSERT[st]);
      if (inserted && (info.order || 0) < 2 && info.cast) {
        if (this.bump(s, 'sf:' + info.cast) >= goal(master, 'sex_friend', 5)) give('sex_friend');
      }
    } else if (event === 'order' && info.action_id) {
      this.mark(s, 'menu:' + info.action_id);
    } else if (event === 'arcade') {
      this.mark(s, 'menu:arcade');
    } else if (event === 'extend') {
      give('first_extend');
    } else if (event === 'gift' && info.success) {
      give('first_gift');
      if (info.preference === 'love') give('loved_gift');
      if (info.item_id === 'star_deed') give('star_gift');
      if (info.aphrodisiac) give('love_drops');
      if (info.item_id === 'wedding_ring') give('ring_bought');
    } else if (event === 'restroom') {
      give('restroom');
    } else if (event === 'camera_roll') {
      give('camera_roll');
    } else if (event === 'smoke') {
      this.set_counter(s, 'cig_last', s.day);
      if (this.bump_daily(s, 'cig') >= goal(master, 'heavy_smoker', 10)) give('heavy_smoker');
    } else if (event === 'eat') {
      if (info.item_id === 'cup_noodles' && this.bump(s, 'noodles') >= goal(master, 'noodles', 20)) give('noodles');
    } else if (event === 'sleep') {
      if ((info.minute || 0) >= MIDNIGHT + goal(master, 'night_owl', 180)) give('night_owl');
    } else if (event === 'buy') {
      if (info.kind === 'gift' && (info.price || 0) > 0) this.bump(s, 'spent', info.price);
      if (info.item_id === 'wedding_ring') give('ring_bought');
    } else if (event === 'unsend_seen') {
      give('unsend');
    }
    return a.got.length > before;
  },

  scan(s, master) {
    const a = this.data(s);
    const before = a.got.length;
    const give = (id) => {
      if (!this.got(s, id)) this.unlock(s, master, id, false);
    };
    const st = s.story || {};
    const seen = st.seen || [];
    if (st.prologue) give('bet');
    if (seen.includes('reunion_kirara')) give('pinky_promise');
    if (seen.includes('rival')) give('rival');
    if (seen.includes('reminder_1') || seen.includes('last_day_dream')) give('last_day');
    if ((st.bad_ends || 0) > 0) give('bad_end');

    let familiar = 0;
    let special = 0;
    let proposed = false;
    let total = 0;
    const stageMap = {};

    for (const r of s.records || []) {
      const order = Rules.relationship(master, r).order;
      stageMap[r.character_id] = order;
      total += r.affection || 0;
      if (order >= 1) {
        familiar += 1;
        give('familiar');
      }
      if (order >= 2) give('friendly');
      if (order >= 3) {
        special += 1;
        give('special');
      }
      if (order >= 4) give('devoted');
      const flags = r.flags || [];
      if (flags.includes('name_known')) give('called_name');
      if (r.contact || flags.includes('contact_exchanged')) give('contact');
      if (flags.includes('call_changed')) give('call_name');
      if (flags.includes('confessed')) give('confess');
      if (flags.includes('proposed')) {
        proposed = true;
        give('proposal');
        give('ring_bought');
        if (!flags.includes('had_sex')) give('pure');
      }
      if (flags.includes('epilogue_seen')) give('epilogue');
      if (flags.includes('hugged')) give('first_hug');
      if (flags.includes('kissed')) give('first_kiss');
      if (flags.includes('deep_kissed')) give('deep_kiss');
      if (flags.includes('seen_nude')) give('undress');
      if (flags.includes('had_sex')) give('first_night');
      if (flags.includes('came_inside')) give('creampie');
      if (flags.includes('ordered')) give('first_order');
      if (flags.includes('cheki_taken')) give('first_cheki');
      if (flags.includes('won_janken')) give('janken_win');
      if ((r.revealed || []).includes('weight')) give('weight');
      const [pKnown] = Rules.profile_count(master, r);
      if (pKnown >= goal(master, 'profile_full', 24)) give('profile_full');
      let mDone = 0;
      for (const m of Object.values(master.Milestones || {})) if (flags.includes(m.flag)) mDone += 1;
      if (mDone >= goal(master, 'milestones_full', 14)) give('milestones_full');
      if ((r.visits || 0) >= goal(master, 'top_fan', 30)) give('top_fan');
    }

    if (familiar >= goal(master, 'dd', 5)) give('dd');
    if (special >= goal(master, 'two_timing', 2)) give('two_timing');
    for (const row of this.rows(master)) {
      if (row.group === 'affection' && total >= row.goal) give(row.id);
    }

    const shops = {};
    for (const [id, cast] of Object.entries(master.Characters || {})) {
      if (cast.available !== false) {
        shops[cast.shop_id] = shops[cast.shop_id] || { all: 0, familiar: 0 };
        shops[cast.shop_id].all += 1;
        if ((stageMap[id] || 0) >= 1) shops[cast.shop_id].familiar += 1;
      }
    }
    for (const box of Object.values(shops)) if (box.all > 0 && box.familiar >= box.all) give('box_oshi');

    const epilogues = Rules.epilogue_count(s);
    if (epilogues >= goal(master, 'bigamy', 2)) give('bigamy');
    if (epilogues >= goal(master, 'ooku', 24)) give('ooku');
    if (proposed && (st.won_day || 0) > 0 && st.won_day <= goal(master, 'speed_marriage', 60) && (st.bad_ends || 0) === 0) {
      give('speed_marriage');
    }

    for (const p of s.photos || []) {
      give('first_cheki');
      const row = (master.Chekis || {})[p.cheki_id];
      if (row && row.rarity === 'super_rare') give('super_rare');
    }

    const skills = s.skills || [];
    if (skills.includes('choices_book')) give('four_cards');
    const shifts = s.work_shifts || 0;
    if (shifts > 0) give('first_work');
    if ((s.work_rank || 0) >= 10) give('master_rank');
    for (const row of s.work_dex || []) if (row.id === 'giant' && row.count > 0) give('giant_pot');
    if ((s.money || 0) >= goal(master, 'rich', 100000000)) give('rich');
    if (this.counter(s, 'spent') >= goal(master, 'oshi_spend', 10000000)) give('oshi_spend');
    if ((s.owned_homes || []).includes('comfort')) give('new_life');
    if ((s.owned_homes || []).includes('penthouse')) give('penthouse');
    if ((s.district_unlocked || 1) >= 2) give('garden');
    if ((s.district_unlocked || 1) >= 3) give('harbor');
    if (s.arcade && s.arcade.clears > 0) give('all_clear');
    if (this.marks_with(s, 'shop:') >= goal(master, 'pilgrimage', 9)) give('pilgrimage');
    if (this.marks_with(s, 'menu:') >= goal(master, 'menu_all', 27)) give('menu_all');
    if (this.marks_with(s, 'state:') >= goal(master, 'all_states', 20)) give('all_states');

    if (s.visit_active && s.visit_character) {
      const vst = s.visit_state_id || '';
      if (vst) {
        this.mark(s, 'state:' + vst);
        if (!a.visit_states.includes(vst)) a.visit_states.push(vst);
      }
      if ((s.level_peak || 0) >= 3) give('heat');
      if ((s.level_peak || 0) >= 4 || (s.climax_count || 0) > 0) give('first_climax');
      const fin = s.h_finishes || [];
      if (fin.includes('face')) give('facial');
      if (fin.includes('mouth')) give('mouth');
      if ((s.h_squirts || 0) > 0) give('squirt');
      if ((s.h_chain_best || 0) >= goal(master, 'hat_trick', 3)) give('hat_trick');
      if (fin.length >= goal(master, 'three_shots', 3)) give('three_shots');
    }

    for (const m of s.messages || []) {
      if (m.direction !== 'outgoing' && master.LineThreads) {
        const th = master.LineThreads[m.thread_id || ''];
        if (th) {
          if (th.trigger === 'ignored_1' || th.trigger === 'ignored_2') give('read_ignore');
          else if (th.trigger === 'curse') give('curse');
          else if (th.trigger === 'lonely') give('neglect');
          else if (th.trigger === 'jealousy') give('oshi_hen');
          else if (th.trigger === 'photo_rare') give('rare_photo');
        }
      }
    }

    return a.got.length > before;
  },
};
