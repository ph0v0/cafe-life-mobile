// 1:1 faithful port of scripts/line.luau (783 lines)
import { Rules, Life } from './core_rules.js';
import { tr, clamp } from './i18n_strings.js';

const STARTS = [300, 720, 1020, 1200, 1440];
const RESPONSIVE = {
  contact: true,
  milestone: true,
  visit_night: true,
  request: true,
  jealousy: true,
  ignored_1: true,
  ignored_2: true,
  curse: true,
  reply_morning: true,
  reply_night: true,
  reply_love: true,
  photo_no: true,
  photo_peek: true,
  photo_one: true,
  photo_rare: true,
  lonely: true,
};
const LOTTERY = ['random', 'unsend', 'errand'];
const CHASE = [
  { trigger: 'ignored_1', hours: 'line_chase_1_hours', fb: 48 },
  { trigger: 'ignored_2', hours: 'line_chase_2_hours', fb: 72 },
  { trigger: 'curse', hours: 'line_curse_hours', fb: 80 },
];
const STAGE_CHANCE = {
  first: 'line_chance_first',
  familiar: 'line_chance_familiar',
  friendly: 'line_chance_friendly',
  special: 'line_chance_special',
  devoted: 'line_chance_devoted',
};
const PHOTO_FALLBACK = {
  rare: ['rare', 'one', 'peek', 'no'],
  one: ['one', 'peek', 'no'],
  peek: ['peek', 'no'],
  no: ['no', 'peek'],
};
const EARLY_FALLBACK = { rare: ['rare', 'no'] };
const H_PHOTO = { peek: true, h: true, rare: true };

let clock = null;
let held = false;
const looked = {};
const pace = {};

function balance(master, key, fb = 0) {
  return Life.value(master, key, fb);
}
function now(s) {
  return s.day * 1440 + s.minute;
}
function stamp_of(s, at) {
  if (at >= s.day * 1440) return [s.day, at - s.day * 1440];
  return [Math.floor(at / 1440), at % 1440];
}
function set_clock(s, at) {
  const [day, minute] = stamp_of(s, at);
  clock = { day, minute, period: Rules.home_period(minute % 1440), at };
}
function cur_day(s) {
  return clock ? clock.day : s.day;
}
function cur_period(s) {
  return clock ? clock.period : Rules.home_period(s.minute);
}
function evening(s) {
  const p = cur_period(s);
  return p === 'evening' || p === 'night';
}
function removeVal(list, val) {
  for (let i = list.length - 1; i >= 0; i--) if (list[i] === val) list.splice(i, 1);
}
function min_order(master, thread) {
  return thread.min_relationship_id ? Rules.relationship_order(master, thread.min_relationship_id) : 0;
}

export const Line = {
  buttons(master) {
    return tr(master).line_buttons;
  },
  period(s) {
    return Rules.home_period(s.minute);
  },
  record(s, id) {
    const r = Rules.character(s, id);
    r.line_flags_seen = r.line_flags_seen || [];
    r.line_once = r.line_once || [];
    r.line_recent = r.line_recent || [];
    r.line_thread = r.line_thread || '';
    r.line_round = r.line_round || 0;
    if (r.line_read_at == null) r.line_read_at = -1;
    r.line_chase = r.line_chase || 0;
    r.line_angry = r.line_angry || 0;
    r.line_visit_day = r.line_visit_day || 0;
    r.line_jealous_day = r.line_jealous_day || 0;
    r.line_jealous_by = r.line_jealous_by || '';
    for (const k of [
      'line_morning_day',
      'line_night_day',
      'line_love_day',
      'line_photo_day',
      'line_count_day',
      'line_count',
      'line_affection_day',
      'line_affection',
      'line_fresh_day',
    ]) {
      r[k] = r[k] || 0;
    }
    r.line_fresh = r.line_fresh || [];
    return r;
  },

  _open_for(s, master, r, thread, order, strict) {
    if (order < min_order(master, thread)) return false;
    if (strict && thread.max_relationship_id && order > Rules.relationship_order(master, thread.max_relationship_id)) return false;
    for (const flag of thread.require_flags || []) if (!Rules.has_flag(r, flag)) return false;
    for (const flag of thread.forbid_flags || []) if (Rules.has_flag(r, flag)) return false;
    if (thread.once && Rules.has(r.line_once, thread.id)) return false;
    if (thread.periods && thread.periods.length > 0 && !thread.periods.includes(cur_period(s))) return false;
    if (strict && r.line_fresh_day === cur_day(s)) {
      for (const flag of thread.require_flags || []) if (Rules.has(r.line_fresh, flag)) return false;
    }
    if (thread.day_type) {
      const cast = master.Characters[r.character_id];
      const off = cast != null && Rules.has(cast.closed_days, (cur_day(s) - 1) % 7);
      if ((thread.day_type === 'off') !== off) return false;
    }
    if (thread.trigger === 'unsend' && clock && clock.past) return false;
    if (thread.awake && clock && clock.asleep) return false;
    return true;
  },

  candidates(s, master, r, trigger, flag = null) {
    const order = Rules.relationship(master, r).order;
    let rows = [];
    for (const thread of Object.values(master.LineThreads || {})) {
      if (
        thread.character_id === r.character_id &&
        thread.trigger === trigger &&
        (flag == null || thread.trigger_flag === flag) &&
        this._open_for(s, master, r, thread, order, !RESPONSIVE[trigger])
      ) {
        rows.push(thread);
      }
    }
    if (RESPONSIVE[trigger] && rows.length > 0) {
      let best = -1;
      for (const t of rows) best = Math.max(best, min_order(master, t));
      rows = rows.filter((t) => min_order(master, t) === best);
    }
    return rows.sort((a, b) => a.order - b.order);
  },

  _pick(rows, r, roll) {
    if (!rows || rows.length === 0) return null;
    const fresh = rows.filter((t) => t.once || !Rules.has(r.line_recent, t.id));
    const pool = fresh.length > 0 ? fresh : rows;
    return pool[clamp(Math.floor(roll * pool.length), 0, pool.length - 1)];
  },

  steps(master, threadId, round, option, role) {
    return Object.values(master.LineSteps || {})
      .filter((r) => r.thread_id === threadId && r.round === round && r.option === option && r.role === role)
      .sort((a, b) => a.step - b.step);
  },
  choice_rows(master, threadId, round) {
    return Object.values(master.LineSteps || {})
      .filter((r) => r.thread_id === threadId && r.round === round && r.role === 'choice')
      .sort((a, b) => a.option - b.option);
  },

  _bubble(s, master, r, threadId, row, direction, text) {
    s.line_serial = (s.line_serial || 0) + 1;
    const photo = row && row.photo_id ? (master.LinePhotos || {})[row.photo_id] : null;
    const day = clock ? clock.day : s.day;
    const minute = clock ? clock.minute : s.minute;
    return {
      id: `${threadId}:${s.line_serial}`,
      character_id: r.character_id,
      day,
      minute,
      direction,
      text,
      image: photo ? photo.image : '',
      reply_label: '',
      reply_text: '',
      unlock_topic: '',
      read: direction === 'outgoing',
      replied: direction === 'outgoing',
      thread_id: threadId,
      photo_id: photo ? photo.id : '',
      unsend: Boolean(row && row.unsend),
      retracted: false,
      hold: false,
    };
  },

  _emit(s, master, r, thread, rows, immediate, vars) {
    s.messages = s.messages || [];
    s.scheduled_messages = s.scheduled_messages || [];
    let holdNext = false;
    for (const row of rows) {
      const txt = vars && vars.other != null ? String(row.text || '').split('{OTHER}').join(vars.other) : row.text || '';
      const m = this._bubble(s, master, r, thread.id, row, 'incoming', txt);
      if (holdNext) {
        m.hold = true;
        s.scheduled_messages.push(m);
      } else if (immediate) {
        s.messages.push(m);
      } else {
        s.scheduled_messages.push(m);
      }
      if (row.unsend) holdNext = true;
    }
  },

  _play_from(s, master, r, thread, round, immediate, vars) {
    let k = round;
    while (true) {
      const her = this.steps(master, thread.id, k, 0, 'her');
      if (her.length === 0) break;
      this._emit(s, master, r, thread, her, immediate, vars);
      if (this.choice_rows(master, thread.id, k).length > 0) {
        r.line_thread = thread.id;
        r.line_round = k;
        r.line_read_at = -1;
        r.line_chase = 0;
        return true;
      }
      k += 1;
    }
    if (r.line_thread === thread.id) {
      r.line_thread = '';
      r.line_round = 0;
      r.line_read_at = -1;
    }
    return false;
  },

  _remember(master, r, thread) {
    if (thread.once) {
      if (!r.line_once.includes(thread.id)) r.line_once.push(thread.id);
    } else {
      removeVal(r.line_recent, thread.id);
      r.line_recent.push(thread.id);
      const cap = Math.max(1, balance(master, 'line_recent', 8));
      while (r.line_recent.length > cap) r.line_recent.shift();
    }
  },

  send(s, master, r, thread, immediate = true, vars = null) {
    this._remember(master, r, thread);
    for (const flag of thread.grant_flags || []) Rules.grant_flag(r, flag);
    if (thread.trigger === 'errand' && thread.item_id) Rules.grant_flag(r, 'want_' + thread.item_id);
    if (thread.trigger === 'ignored_1' || thread.trigger === 'ignored_2' || thread.trigger === 'curse') {
      this._emit(s, master, r, thread, this.steps(master, thread.id, 1, 0, 'her'), immediate, vars);
      if (this.choice_rows(master, thread.id, 1).length > 0) {
        r.line_thread = thread.id;
        r.line_round = 1;
      }
      return;
    }
    if (r.line_thread) {
      r.line_thread = '';
      r.line_round = 0;
      r.line_read_at = -1;
      r.line_chase = 0;
    }
    this._play_from(s, master, r, thread, 1, immediate, vars);
  },

  retract(s) {
    const cur = now(s);
    for (const m of s.messages || []) {
      if (m.unsend && !m.retracted && (m.day !== s.day || m.minute !== s.minute) && (looked[m.id] ?? -1) < cur) {
        m.retracted = true;
      }
    }
  },
  unsend_pending(s, characterId) {
    for (const m of s.messages || []) {
      if (m.character_id === characterId && m.unsend && !m.retracted) return true;
    }
    return false;
  },
  unread(s, characterId = null) {
    let count = 0;
    for (const m of s.messages || []) {
      if (m.direction === 'incoming' && !m.read && (characterId == null || m.character_id === characterId)) count += 1;
    }
    return count;
  },

  scan(s, master, r) {
    let best = null;
    let rank = -2;
    if (r.line_fresh_day !== s.day) {
      r.line_fresh_day = s.day;
      r.line_fresh = [];
    }
    for (const flag of r.flags || []) {
      if (!r.line_flags_seen.includes(flag)) {
        r.line_flags_seen.push(flag);
        r.line_fresh.push(flag);
        const thread = this.candidates(s, master, r, 'milestone', flag)[0];
        let mRank = -1;
        for (const row of Object.values(master.Milestones || {})) if (row.flag === flag) mRank = row.order;
        if (thread && mRank > rank) {
          best = thread;
          rank = mRank;
        }
      }
    }
    return best;
  },

  fixed(s, master, r, roll, milestone = null, missed = 0) {
    if (!r.line_ready) {
      r.line_ready = true;
      r.line_flags_seen = [...(r.flags || [])];
      const thread = this.candidates(s, master, r, 'contact')[0];
      if (thread) {
        this.send(s, master, r, thread, true);
        return true;
      }
      return false;
    }
    const best = milestone != null ? milestone : this.scan(s, master, r);
    if (best) {
      this.send(s, master, r, best, true);
      r.line_visit_day = s.day;
      return true;
    }
    if (r.last_visit_day === s.day && r.line_visit_day !== s.day) {
      r.line_visit_day = s.day;
      if (missed > 0) {
        const saved = clock;
        set_clock(s, now(s));
        let done = this.evening_events(s, master, r, roll);
        for (let i = 0; i < missed; i++) {
          if (done) break;
          done = this.lottery(s, master, r, roll);
        }
        clock = saved;
        if (done) return true;
      }
      if (roll() < balance(master, 'line_visit_chance', 0.7)) {
        const thread = this._pick(this.candidates(s, master, r, 'visit_night'), r, roll());
        if (thread) {
          this.send(s, master, r, thread, true);
          return true;
        }
      }
    }
    return false;
  },

  chase(s, master, r, roll, limit) {
    let sent = 0;
    const lim = limit != null ? limit : now(s);
    while (r.line_thread && r.line_read_at >= 0 && r.line_chase < CHASE.length) {
      const step = CHASE[r.line_chase];
      const due = r.line_read_at + Math.floor(balance(master, step.hours, step.fb) * 60);
      if (due > lim) break;
      r.line_chase += 1;
      if (r.line_chase === 2) r.line_angry = Math.max(r.line_angry, 1);
      else if (r.line_chase === 3) r.line_angry = 2;
      const saved = clock;
      set_clock(s, due);
      const thread = this._pick(this.candidates(s, master, r, step.trigger), r, roll());
      if (thread) {
        this.send(s, master, r, thread, true);
        sent += 1;
      }
      clock = saved;
    }
    return sent;
  },

  evening_events(s, master, r, roll) {
    if (!evening(s)) return false;
    for (const flag of [...(r.flags || [])]) {
      if (flag.startsWith('line_req_')) {
        const thread = this.candidates(s, master, r, 'request', flag)[0];
        removeVal(r.flags, flag);
        if (thread) {
          this.send(s, master, r, thread, true);
          return true;
        }
      }
    }
    if (r.line_jealous_day !== 0 && r.line_jealous_day < cur_day(s)) r.line_jealous_day = 0;
    if (r.line_jealous_day !== 0 && r.line_jealous_day === cur_day(s)) {
      r.line_jealous_day = 0;
      const other = master.Characters[r.line_jealous_by];
      const thread = this._pick(this.candidates(s, master, r, 'jealousy'), r, roll());
      if (thread) {
        this.send(s, master, r, thread, true, { other: other ? other.name : '' });
        return true;
      }
    }
    return false;
  },

  lonely(s, master, r, roll) {
    if (r.line_thread || this.unread(s, r.character_id) > 0 || this.typing(s, r.character_id)) return false;
    let since = Math.max(r.last_visit_day || 0, r.contact_day || 0);
    for (const m of s.messages || []) {
      if (m.character_id === r.character_id && m.direction === 'outgoing') since = Math.max(since, m.day);
    }
    if (cur_day(s) - since < balance(master, 'line_lonely_days', 3)) return false;
    for (const m of s.messages || []) {
      const thread = (master.LineThreads || {})[m.thread_id];
      if (m.character_id === r.character_id && thread && thread.trigger === 'lonely' && m.day >= since) return false;
    }
    const thread = this._pick(this.candidates(s, master, r, 'lonely'), r, roll());
    if (!thread) return false;
    this.send(s, master, r, thread, true);
    return true;
  },

  _lottery_pick(s, master, r, rollVal) {
    const rows = [];
    for (const trig of LOTTERY) {
      for (const thread of this.candidates(s, master, r, trig)) {
        if (!(thread.trigger === 'errand' && thread.item_id && Rules.has_flag(r, 'want_' + thread.item_id))) {
          rows.push(thread);
        }
      }
    }
    let best = -1;
    for (const t of rows) {
      if (t.once || !Rules.has(r.line_recent, t.id)) best = Math.max(best, t.priority || 0);
    }
    if (best < 0) return this._pick(rows, r, rollVal);
    const tier = rows.filter((t) => (t.priority || 0) === best).sort((a, b) => a.order - b.order);
    return this._pick(tier, r, rollVal);
  },

  lottery(s, master, r, roll) {
    if (r.line_thread || this.unread(s, r.character_id) > 0 || this.typing(s, r.character_id)) return false;
    if (r.line_count_day !== cur_day(s)) {
      r.line_count_day = cur_day(s);
      r.line_count = 0;
    }
    const stage = Rules.relationship(master, r);
    const cap = balance(master, stage.order >= Rules.relationship_order(master, 'special') ? 'line_daily_max_close' : 'line_daily_max', 2);
    if (r.line_count >= cap) return false;
    if (roll() >= balance(master, STAGE_CHANCE[stage.id] || 'line_chance_first', 0.12)) return false;
    const thread = this._lottery_pick(s, master, r, roll());
    if (!thread) return false;
    r.line_count += 1;
    const saved = clock;
    if (thread.trigger === 'unsend') clock = null;
    this.send(s, master, r, thread, true);
    clock = saved;
    return true;
  },

  passed(from, to) {
    const out = [];
    for (let d = Math.floor(from / 1440) - 1; d <= Math.floor(to / 1440); d++) {
      for (let i = 0; i < STARTS.length; i++) {
        const at = d * 1440 + STARTS[i];
        if (at > from && at <= to) {
          const nextStart = i + 1 < STARTS.length ? d * 1440 + STARTS[i + 1] : (d + 1) * 1440 + STARTS[0];
          out.push({ start: at, finish: Math.min(nextStart, to) });
        }
      }
    }
    return out.sort((a, b) => a.start - b.start);
  },

  tick(s, master, roll = Math.random) {
    const nowMin = now(s);
    if (!master.LineThreads || Object.keys(master.LineThreads).length === 0) {
      s.line_stamp = nowMin;
      return 0;
    }
    if (s.visit_active) {
      held = true;
      return 0;
    }
    const withCast = held ? s.visit_character : null;
    held = false;
    this.retract(s);
    let last = s.line_stamp || 0;
    if (last < 1440 || last > nowMin) last = nowMin;
    last = Math.max(last, nowMin - 2 * 1440);
    s.line_stamp = nowMin;

    const casts = [];
    for (const id of Rules.cast_ids(master)) {
      for (const r of s.records || []) {
        if (r.character_id === id && r.contact) casts.push(this.record(s, id));
      }
    }
    let sent = 0;
    const news = {};
    const wake = s.day * 1440 + balance(master, 'morning_minute', 540);
    for (const r of casts) if (r.line_ready) news[r.character_id] = this.scan(s, master, r) || false;
    const missed = {};
    for (const span of this.passed(last, nowMin)) {
      let taken = false;
      for (const r of casts) {
        if (r.line_ready) sent += this.chase(s, master, r, roll, span.finish);
        if (r.line_ready && r.character_id === withCast && r.last_visit_day === s.day && r.line_visit_day !== s.day) {
          missed[r.character_id] = (missed[r.character_id] || 0) + 1;
        } else if (r.line_ready) {
          set_clock(s, span.start + Math.floor(roll() * Math.max(0, span.finish - span.start)));
          clock.past = span.finish < nowMin;
          clock.asleep = span.start < wake;
          if (this.evening_events(s, master, r, roll)) sent += 1;
          else if (!taken && (this.lonely(s, master, r, roll) || this.lottery(s, master, r, roll))) {
            sent += 1;
            taken = true;
          }
          clock = null;
        }
      }
    }
    for (const r of casts) {
      const ms = news[r.character_id] || null;
      if (this.fixed(s, master, r, roll, ms, missed[r.character_id] || 0)) sent += 1;
      sent += this.chase(s, master, r, roll, nowMin);
    }
    return sent;
  },

  has_photo(s, photoId) {
    for (const row of s.line_photos || []) if (row.photo_id === photoId) return true;
    return false;
  },
  bubble_minutes(master, m) {
    const photo = m.photo_id && !m.retracted ? (master.LinePhotos || {})[m.photo_id] : null;
    if (photo && H_PHOTO[photo.tier]) return balance(master, 'line_h_photo_minutes', 30);
    return balance(master, 'line_bubble_minutes', 3);
  },

  read(s, master, characterId) {
    s.line_photos = s.line_photos || [];
    const r = this.record(s, characterId);
    let minutes = 0;
    for (const m of s.messages || []) {
      if (m.character_id === characterId && m.direction === 'incoming' && !m.read) {
        m.read = true;
        minutes += this.bubble_minutes(master, m);
        if (m.photo_id && !m.retracted && !this.has_photo(s, m.photo_id)) {
          s.line_photos.push({ photo_id: m.photo_id, character_id: characterId, day: s.day });
        }
      }
    }
    if (minutes > 0) {
      s.minute += minutes;
      Life.expire(s);
    }
    for (const m of s.messages || []) {
      if (m.character_id === characterId && m.unsend && !m.retracted && looked[m.id] == null) {
        looked[m.id] = now(s);
      }
    }
    if (r.line_thread && r.line_read_at < 0 && !this.typing(s, characterId)) r.line_read_at = now(s);
    return minutes;
  },

  typing(s, characterId) {
    for (const m of s.scheduled_messages || []) {
      if (m.character_id === characterId && !m.hold) return true;
    }
    return false;
  },
  later(s, characterId) {
    const cur = now(s);
    for (const m of s.scheduled_messages || []) {
      if (m.character_id === characterId && !m.hold && m.day * 1440 + m.minute > cur) return true;
    }
    return false;
  },

  contacts(s, master) {
    const rows = [];
    for (const record of s.records || []) {
      const cast = master.Characters[record.character_id];
      if (cast && record.contact) {
        let last = null;
        let stamp = -1;
        let arrival = 0;
        (s.messages || []).forEach((m, i) => {
          const at = m.day * 1440 + m.minute;
          if (m.character_id === cast.id && at >= stamp) {
            last = m;
            stamp = at;
            arrival = i + 1;
          }
        });
        const lat = this.later(s, cast.id);
        const together = s.visit_active && s.visit_character === cast.id;
        rows.push({
          id: cast.id,
          cast,
          last,
          stamp,
          arrival,
          unread: this.unread(s, cast.id),
          typing: !together && !lat && this.typing(s, cast.id),
          later: lat,
        });
      }
    }
    return rows.sort((a, b) => {
      if (a.stamp !== b.stamp) return b.stamp - a.stamp;
      if (a.arrival !== b.arrival) return b.arrival - a.arrival;
      if ((a.cast.order || 0) !== (b.cast.order || 0)) return (a.cast.order || 0) - (b.cast.order || 0);
      return a.id < b.id ? -1 : 1;
    });
  },

  pace(characterId, on) {
    pace[characterId] = !!on;
  },
  paced(characterId) {
    return pace[characterId] === true;
  },

  _gain(s, master, r, requested) {
    if (!requested) return 0;
    if (r.line_affection_day !== s.day) {
      r.line_affection_day = s.day;
      r.line_affection = 0;
    }
    if (requested < 0) {
      const floor = Rules.relationship(master, r).threshold;
      const loss = Math.max(requested, floor - r.affection);
      r.affection += loss;
      return loss;
    }
    const allowed = Math.max(0, balance(master, 'line_affection_day_cap', 12) - r.line_affection);
    const val = Rules.affection_gain(master, r, Math.min(requested, allowed));
    r.affection += val;
    r.line_affection += val;
    return val;
  },

  choices(s, master, characterId) {
    const r = this.record(s, characterId);
    if (!r.line_thread || this.typing(s, characterId) || this.unsend_pending(s, characterId)) return [];
    return this.choice_rows(master, r.line_thread, r.line_round);
  },

  choose(s, master, characterId, option) {
    const r = this.record(s, characterId);
    const thread = (master.LineThreads || {})[r.line_thread];
    if (!thread) {
      r.line_thread = '';
      return [false, 0];
    }
    const choice = this.choices(s, master, characterId).find((c) => c.option === option);
    if (!choice) return [false, 0];
    const mins = balance(master, 'line_bubble_minutes', 3);
    if (mins > 0) {
      s.minute += mins;
      Life.expire(s);
    }
    for (const m of s.messages || []) if (m.character_id === characterId && m.thread_id === thread.id) m.replied = true;
    s.messages.push(this._bubble(s, master, r, thread.id, null, 'outgoing', choice.text));
    const val = this._gain(s, master, r, choice.affection_gain || 0);
    for (const flag of choice.grant_flags || []) Rules.grant_flag(r, flag);
    const round = r.line_round;
    r.line_thread = '';
    r.line_round = 0;
    r.line_read_at = -1;
    r.line_chase = 0;
    r.line_angry = 0;
    this._emit(s, master, r, thread, this.steps(master, thread.id, round, option, 'answer'), false, null);
    this._play_from(s, master, r, thread, round + 1, false, null);
    return [true, val];
  },

  button(master, kind) {
    return this.buttons(master).find((b) => b.kind === kind) || null;
  },
  button_reason(s, master, characterId, kind) {
    const t = tr(master);
    const btn = this.button(master, kind);
    if (!btn) return t.line_err_contact;
    const r = this.record(s, characterId);
    if (!r.contact) return t.line_err_contact;
    if (r[btn.field] === s.day) return t.line_err_sent;
    if (this.typing(s, characterId)) return t.line_err_typing;
    if (r.line_chase > 0 || r.line_angry > 0) return t.line_err_angry;
    const need = kind === 'morning' || kind === 'night' ? kind : '';
    if (need && this.period(s) !== need) return need === 'morning' ? t.line_err_morning : t.line_err_night;
    if (kind === 'love' && !Rules.has_flag(r, 'confessed')) return t.line_err_love;
    return null;
  },

  photo_tier(master, r, roll) {
    const order = Rules.relationship(master, r).order;
    if (order < Rules.relationship_order(master, 'special')) {
      if (roll < balance(master, 'line_photo_early_peek', 0.35)) return 'peek';
      if (order >= Rules.relationship_order(master, 'friendly') && roll >= 1 - balance(master, 'line_photo_early_rare', 0.07)) return 'rare';
      return 'no';
    }
    const weights = [
      ['no', balance(master, 'line_photo_no', 0.25)],
      ['peek', balance(master, 'line_photo_peek', 0.3)],
      ['one', balance(master, 'line_photo_one', 0.38)],
      ['rare', balance(master, 'line_photo_rare', 0.07)],
    ];
    let total = 0;
    for (const w of weights) total += w[1];
    let at = roll * total;
    for (const w of weights) {
      at -= w[1];
      if (at < 0) return w[0];
    }
    return 'no';
  },

  photo_thread(s, master, r, tier, roll) {
    const early = Rules.relationship(master, r).order < Rules.relationship_order(master, 'special');
    const list = (early && EARLY_FALLBACK[tier]) || PHOTO_FALLBACK[tier] || [tier];
    for (const t of list) {
      const rows = this.candidates(s, master, r, 'photo_' + t);
      if (rows.length > 0) {
        const unseen = rows.filter((th) => {
          for (const st of Object.values(master.LineSteps || {})) {
            if (st.thread_id === th.id && st.photo_id && !this.has_photo(s, st.photo_id)) return true;
          }
          return false;
        });
        return [this._pick(unseen.length > 0 ? unseen : rows, r, roll), t];
      }
    }
    return [null, tier];
  },

  press(s, master, characterId, kind, roll = Math.random(), pickRoll = Math.random()) {
    if (this.button_reason(s, master, characterId, kind)) return [false, 0, ''];
    const btn = this.button(master, kind);
    const r = this.record(s, characterId);
    r[btn.field] = s.day;
    const mins = balance(master, 'line_send_minutes', 15);
    if (mins > 0) {
      s.minute += mins;
      Life.expire(s);
    }
    if (kind === 'photo') Life.change(s, 0, -balance(master, 'line_photo_spirit', 10));
    s.messages = s.messages || [];
    s.scheduled_messages = s.scheduled_messages || [];
    s.messages.push(this._bubble(s, master, r, 'button_' + kind, null, 'outgoing', btn.text));
    let thread = null;
    let tier = '';
    if (kind === 'photo') [thread, tier] = this.photo_thread(s, master, r, this.photo_tier(master, r, roll), pickRoll);
    else thread = this._pick(this.candidates(s, master, r, btn.trigger), r, pickRoll);
    if (thread) {
      this._remember(master, r, thread);
      this._play_from(s, master, r, thread, 1, false, null);
    }
    const val =
      kind !== 'photo'
        ? this._gain(s, master, r, balance(master, 'line_button_affection', 1))
        : thread && tier !== 'no'
          ? this._gain(s, master, r, balance(master, 'line_photo_affection', 1))
          : 0;
    return [true, val, tier];
  },

  nominated(s, master, id, shopId) {
    for (const r of s.records || []) {
      const cast = master.Characters[r.character_id];
      if (r.character_id !== id && cast && cast.shop_id === shopId && r.contact && (r.visits || 0) > 0) {
        r.line_jealous_day = s.day;
        r.line_jealous_by = id;
      }
    }
  },
  errand_gift(s, master, r, itemId) {
    if (!itemId || !Rules.has_flag(r, 'want_' + itemId)) return [0, null];
    removeVal(r.flags, 'want_' + itemId);
    Rules.grant_flag(r, 'errand_done_' + itemId);
    let steps = null;
    for (const thread of Object.values(master.LineThreads || {})) {
      if (thread.character_id === r.character_id && thread.trigger === 'errand' && thread.item_id === itemId) {
        const rows = this.steps(master, thread.id, 0, 0, 'done');
        if (rows.length > 0) steps = rows.map((row) => ({ id: row.id, speaker: 'her', text: row.text }));
      }
    }
    return [balance(master, 'errand_bonus', 15), steps];
  },
  settle(r) {
    r.line_angry = 0;
    r.line_chase = 0;
    r.line_thread = '';
    r.line_round = 0;
    r.line_read_at = -1;
  },
};

Rules.use_line(Line);
