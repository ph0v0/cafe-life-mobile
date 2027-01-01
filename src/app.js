// Master Mobile Portrait Controller for Concafe Life Simulator Web Remake
import {
  Trial,
  StoryRules,
  Life,
  Condition,
  Housing,
  TV,
  Restroom,
  ArcadeRules,
  Rules,
} from './rules/core_rules.js';
import { Deck } from './rules/deck.js';
import { Line } from './rules/line.js';
import { WorkRules } from './rules/work_rules.js';
import { Achievements } from './rules/achievements.js';
import { ArcadeGame } from './rules/arcade_sim.js';
import { AudioManager } from './audio.js';
import { WorkController } from './work_view.js';
import { StoryController } from './story_view.js';
import { clamp } from './rules/i18n_strings.js';
import {
  DEFAULT_VIDEO_ANCHORS,
  normalizeEntry,
  computeVideoBox,
} from './video_framing.js';

const SAVE_KEY = 'concafe_mobile_save_v1';
const PREF_KEY = 'concafe_mobile_pref_v1';

// Exact building coordinates mapped to our newly generated 9:16 vertical district illustrations
const VERTICAL_SHOP_COORDS = {
  oldtown: {
    memento: [0.18, 0.29],
    milky: [0.79, 0.41],
    nyan: [0.21, 0.49],
    chocolate: [0.48, 0.58],
    bookstore: [0.83, 0.57],
    mart: [0.21, 0.70],
    diner: [0.83, 0.74],
  },
  garden: {
    aoharu: [0.21, 0.31],
    nurse: [0.76, 0.33],
    jewel: [0.84, 0.45],
    splash: [0.18, 0.52],
    beauty: [0.81, 0.61],
    deli: [0.21, 0.72],
    estate: [0.84, 0.79],
  },
  harbor: {
    gourmet: [0.31, 0.29],
    brand: [0.31, 0.48],
    motors: [0.78, 0.56],
    neo: [0.17, 0.62],
    taoyuan: [0.21, 0.80],
    mermaid: [0.80, 0.79],
  },
};

const CAFE_THEMES = {
  milky: ['#e46c9a', '#593048', '♡'],
  memento: ['#8f3a58', '#2a1828', '✞'],
  nyan: ['#d4845a', '#4a2c24', '🐾'],
  aoharu: ['#e07a8c', '#422c3a', '🌸'],
  nurse: ['#c965b8', '#391f45', '✚'],
  splash: ['#3ba9d4', '#183852', '💧'],
  mermaid: ['#48b8d0', '#1e3554', '🐚'],
  neo: ['#7f5af0', '#1a1638', '⚡'],
  taoyuan: ['#c84646', '#3c181d', '🏮'],
};

// Exact per-video face/focal horizontal center `cx` (0..1) and knee-concealment `coverNorm` (0..1)
// measured directly across all 33 character MP4 frames (1280x720)
const VIDEO_FACE_ANCHORS = {
  'assets/videos/clara-idle.mp4': { cx: 0.5, cover: 0.83 },
  'assets/videos/clara-idle-aroused.mp4': { cx: 0.5, cover: 0.83 },
  'assets/videos/clara-smile.mp4': { cx: 0.5, cover: 0.83 },
  'assets/videos/clara-blush.mp4': { cx: 0.5, cover: 0.83 },
  'assets/videos/clara-chuckle.mp4': { cx: 0.5, cover: 0.83 },
  'assets/videos/clara-breasts-loop.mp4': { cx: 0.505, cover: 0.92 },
  'assets/videos/clara-mopen-loop.mp4': { cx: 0.505, cover: 0.94 },
  'assets/videos/clara-hug-loop.mp4': { cx: 0.51, cover: 0.92 },
  'assets/videos/clara-kiss-loop.mp4': { cx: 0.5, cover: 0.92 },
  'assets/videos/clara-deep-kiss-loop.mp4': { cx: 0.44, cover: 0.92 },
  'assets/videos/clara-back-loop.mp4': { cx: 0.47, cover: 0.94 },

  'assets/videos/emma-idle.mp4': { cx: 0.53, cover: 0.83 },
  'assets/videos/emma-idle-aroused.mp4': { cx: 0.53, cover: 0.83 },
  'assets/videos/emma-smile.mp4': { cx: 0.53, cover: 0.83 },
  'assets/videos/emma-blush.mp4': { cx: 0.53, cover: 0.83 },
  'assets/videos/emma-chuckle.mp4': { cx: 0.53, cover: 0.83 },
  'assets/videos/emma-breasts-loop.mp4': { cx: 0.53, cover: 0.92 },
  'assets/videos/emma-mopen-loop.mp4': { cx: 0.53, cover: 0.94 },
  'assets/videos/emma-hug-loop.mp4': { cx: 0.49, cover: 0.92 },
  'assets/videos/emma-kiss-loop.mp4': { cx: 0.46, cover: 0.92 },
  'assets/videos/emma-deep-kiss-loop.mp4': { cx: 0.46, cover: 0.92 },
  'assets/videos/emma-back-loop.mp4': { cx: 0.5, cover: 0.94 },

  'assets/videos/sophia-idle.mp4': { cx: 0.46, cover: 0.83 },
  'assets/videos/sophia-idle-aroused.mp4': { cx: 0.46, cover: 0.83 },
  'assets/videos/sophia-smile.mp4': { cx: 0.46, cover: 0.83 },
  'assets/videos/sophia-blush.mp4': { cx: 0.46, cover: 0.83 },
  'assets/videos/sophia-chuckle.mp4': { cx: 0.46, cover: 0.83 },
  'assets/videos/sophia-breasts-loop.mp4': { cx: 0.46, cover: 0.92 },
  'assets/videos/sophia-mopen-loop.mp4': { cx: 0.51, cover: 0.94 },
  'assets/videos/sophia-hug-loop.mp4': { cx: 0.48, cover: 0.92 },
  'assets/videos/sophia-kiss-loop.mp4': { cx: 0.45, cover: 0.92 },
  'assets/videos/sophia-deep-kiss-loop.mp4': { cx: 0.43, cover: 0.92 },
  'assets/videos/sophia-back-loop.mp4': { cx: 0.46, cover: 0.94 },
};

function defaultProgress() {
  return {
    photos: [],
    pending_cheki_id: '',
    money: 10000000,
    _migrated_10m_v1: true,
    day: 1,
    minute: 1080,
    records: [],
    bag: [{ item_id: 'riceball', quantity: 3 }],
    skills: [],
    visit_active: false,
    visit_character: 'clara',
    visit_shop: 'milky',
    turns: 0,
    visit_start_affection: 0,
    visit_spent: 0,
    visit_successes: 0,
    visit_actions: 0,
    extended: false,
    extensions: 0,
    last_action: '',
    repeat_count: 0,
    total_dishes: 0,
    best_shift: 0,
    best_dishes: 0,
    visit_flags: [],
    scene_action_id: '',
    player_name: '',
    name_confirmed: false,
    visit_action_history: [],
    messages: [],
    scheduled_messages: [],
    visit_closing: false,
    visit_state_id: 'idle',
    hand: [],
    hand_epoch: 0,
    topic_heat: [],
    card_cooldowns: [],
    card_recent: [],
    guaranteed: 0,
    gold_drawn: false,
    janken_pending: false,
    rerolls_used: 0,
    visit_cards_played: 0,
    level_peak: 0,
    climax_count: 0,
    relation_reports: [],
    pending_her_turn_id: '',
    visit_her_turns: 0,
    visit_words: [],
    visit_opening: '',
    line_stamp: 0,
    line_serial: 0,
    line_photos: [],
    home_id: 'tatami',
    owned_homes: ['tatami'],
    work_income: 0,
    work_rank: 1,
    work_tools: [],
    work_dex: [],
    work_shifts: 0,
    hunger: 80,
    spirit: 85,
    district_id: 'oldtown',
    district_unlocked: 1,
    sleep_pending: false,
    buffs: [],
    arcade: { hi: 0, best_stage: 1, plays: 0, clears: 0 },
    comfort: 0,
    streak_key: '',
    streak_count: 0,
    h_ejac: 0,
    h_chain: 0,
    h_chain_best: 0,
    h_squirts: 0,
    h_finishes: [],
    h_best_chain: 0,
    h_best_orgasms: 0,
    story: { prologue: false, seen: [], day_shift: 0, bad_ends: 0, won_day: 0 },
    achievements: {
      got: [],
      notice: [],
      unseen: [],
      rewards_seen: [],
      counts: [],
      daily: [],
      marks: [],
      today_shops: [],
      today_day: 0,
      visit_states: [],
    },
    tv: { next_day: 5, watched: 0 },
  };
}

class ConcafeMobileApp {
  constructor() {
    this.prefs = this._loadPrefs();
    this.lang = this.prefs.lang || 'zh';
    Trial.set(Boolean(this.prefs.trialMode));

    this.state = this._loadSave();
    this.master = null;
    this.loadedCasts = new Set();
    this.existingAssets = new Set();

    this.audio = new AudioManager();
    this.audio.setEnabled(this.prefs.sound !== false);
    this.audio.setMusicVolume(this.prefs.musicVolume ?? 0.18);

    this.work = new WorkController(this);
    this.story = new StoryController(this);
    this.arcadeGame = null;

    this.screen = 'home';
    this.activeBgSlot = 'a';
    this.currentBgUrl = '';
    this._videosUnlocked = false;
    this.videoBlobCache = new Map();
    this.preloadedCasts = new Set();
    this.videoAnchorsMap = { ...DEFAULT_VIDEO_ANCHORS.videos };

    // 1:1 game.luau 4-layer video director state (idle_video + scene_a + scene_b + smile_video)
    this.sceneSlot = '';
    this.sceneVideoNow = '';
    this.scenes = {
      a: this._emptySlotState(),
      b: this._emptySlotState(),
    };
    this.smileState = {
      pending: false,
      active: false,
      ending: false,
      started: 0,
      fadeIn: 0,
      fadeOut: 0,
      last: '',
      serial: 0,
    };
    this.idleFloorPath = '';
    this.idleFloorPending = false;
    this._restroomAway = false;
    this._firstLoopHold = null;
    this._introMode = null; // { slot, loop, isTake, started, onIntroDone }
    this._deferredUndress = null; // { intro, afterState, postSteps }
    this._farewellStarted = false;
    this._postHShowing = false;
    this._videoTickerRaf = 0;

    this.receptionShop = 'milky';
    this.receptionPicked = 'clara';
    this.dialogueQueue = [];
    this.onDialogueDone = null;
    this.uiHidden = false;
    this.lineRoomCast = '';
    this.linePaceTimer = null;
  }

  t(zh, ja) {
    return this.lang === 'ja' ? ja : zh;
  }

  _loadPrefs() {
    try {
      return JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
    } catch {
      return {};
    }
  }

  savePrefs() {
    this.prefs = {
      lang: this.lang,
      sound: this.audio.enabled,
      musicVolume: this.audio.musicVolume,
      trialMode: Trial.on,
    };
    localStorage.setItem(PREF_KEY, JSON.stringify(this.prefs));
  }

  _loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaultProgress();
      const parsed = JSON.parse(raw);
      const merged = { ...defaultProgress(), ...parsed };
      if (!parsed._migrated_10m_v1) {
        merged.money = Math.max(merged.money || 0, 10000000);
        merged._migrated_10m_v1 = true;
        try {
          localStorage.setItem(SAVE_KEY, JSON.stringify(merged));
        } catch {
          // Ignore write error
        }
      }
      return merged;
    } catch {
      return defaultProgress();
    }
  }

  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
    } catch (e) {
      console.warn('Save failed:', e);
    }
  }

  resetSave() {
    localStorage.removeItem(SAVE_KEY);
    this.state = defaultProgress();
    this.save();
  }

  hasAsset(relPath) {
    if (!relPath) return false;
    const clean = relPath.replace(/^\/+/, '');
    return this.existingAssets.has(clean);
  }

  async loadVideoAnchorsConfig() {
    try {
      const res = await fetch(`./src/video_anchors.json?t=${Date.now()}`);
      if (res.ok) {
        const json = await res.json();
        if (json && json.videos) {
          this.videoAnchorsMap = { ...DEFAULT_VIDEO_ANCHORS.videos, ...json.videos };
        }
      }
    } catch {
      // Fallback to built-in DEFAULT_VIDEO_ANCHORS
    }
  }

  async init() {
    this._bindGlobalEvents();
    this._bindAnchorLiveChannel();
    await Promise.all([this.loadLanguageData(this.lang), this.loadVideoAnchorsConfig()]);

    // Lazy-preload only the active/focus cast + any contacted/visited casts for fast mobile cold-boot
    const preloadIds = new Set([this.state.visit_character || 'clara']);
    for (const r of this.state.records || []) {
      if (r.contact || (r.visits || 0) > 0) preloadIds.add(r.character_id);
    }
    await Promise.all(Array.from(preloadIds).filter(Boolean).map((id) => this.ensureCastLoaded(id)));

    this.applyStaticTranslations();
    this.refreshHud();

    if (this.state.visit_active && this.master.Characters[this.state.visit_character]) {
      await this.ensureCastLoaded(this.state.visit_character);
      await this.preloadCastVideos(this.state.visit_character);
      if (!this.state.hand || this.state.hand.length === 0) Deck.deal(this.state, this.master);
      this.enterLoungeScreen(false);
    } else {
      this.navigate('home');
      if (!this.state.name_confirmed) {
        this.openNameModal(true);
      }
    }
  }

  async _fetchApiJson(dynamicPath, staticPath) {
    const isLocalServer =
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1' ||
      location.hostname.startsWith('192.168.') ||
      location.hostname.startsWith('10.') ||
      location.hostname.startsWith('198.18.');
    const primary = isLocalServer ? dynamicPath : staticPath;
    const secondary = isLocalServer ? staticPath : dynamicPath;
    try {
      const r1 = await fetch(primary);
      if (r1.ok) return await r1.json();
    } catch {
      // Fall through to secondary
    }
    const r2 = await fetch(secondary);
    return await r2.json();
  }

  async loadLanguageData(lang) {
    this.lang = lang === 'ja' ? 'ja' : 'zh';
    const dataVer = '20270101_p2b';
    const core = await this._fetchApiJson(
      `./api/core?lang=${this.lang}&v=${dataVer}`,
      `./static_api/core.${this.lang}.json?v=${dataVer}`
    );
    this.existingAssets = new Set(core.existingAssets || []);
    this.master = {
      ...core,
      Cards: { ...(core.SystemCards || {}) },
      CardLines: {},
      CastStates: {},
      ActionLines: {},
      HerTurns: {},
      HerTurnLines: {},
      MomentLines: {},
      EpilogueLines: {},
      Profiles: {},
      Chekis: {},
      LineThreads: {},
      LineSteps: {},
      LinePhotos: {},
    };
    const prevLoaded = Array.from(this.loadedCasts);
    this.loadedCasts.clear();
    await Promise.all(prevLoaded.map((id) => this.ensureCastLoaded(id)));
  }

  async ensureCastLoaded(castId) {
    if (!castId || this.loadedCasts.has(castId)) return;
    const enc = encodeURIComponent(castId);
    const hasZhCastBundle = castId === 'clara' || castId === 'emma' || castId === 'sophia';
    const staticLang = this.lang === 'zh' && hasZhCastBundle ? 'zh' : 'ja';
    const dataVer = '20270101_p2b';
    const data = await this._fetchApiJson(
      `./api/cast/${enc}?lang=${this.lang}&v=${dataVer}`,
      `./static_api/cast/${enc}.${staticLang}.json?v=${dataVer}`
    );
    for (const key of [
      'Cards',
      'CardLines',
      'CastStates',
      'ActionLines',
      'HerTurns',
      'HerTurnLines',
      'MomentLines',
      'EpilogueLines',
      'Profiles',
      'Chekis',
      'LineThreads',
      'LineSteps',
      'LinePhotos',
    ]) {
      if (data[key]) Object.assign(this.master[key], data[key]);
    }
    this.loadedCasts.add(castId);
  }

  async toggleLanguage() {
    const next = this.lang === 'zh' ? 'ja' : 'zh';
    this.audio.play('ui_tap');
    await this.loadLanguageData(next);
    this.savePrefs();
    this.applyStaticTranslations();
    this.refreshHud();
    if (this.screen === 'home') this.renderHome();
    else if (this.screen === 'city') this.renderCity();
    else if (this.screen === 'reception') this.renderReception();
    else if (this.screen === 'lounge') this.renderLounge();
    else if (this.screen === 'work') this.work.open();
    this.toast(this.lang === 'zh' ? '已切换为简体中文' : '日本語に切り替えました');
  }

  // ─── Stage Background & Smart Face-Centered Video Framing ─────────────────
  setBackground(relPath) {
    if (!relPath) return;
    const url = './' + relPath.replace(/^\/+/, '');
    if (this.currentBgUrl === url) return;
    this.currentBgUrl = url;
    const serial = (this._bgSerial = (this._bgSerial || 0) + 1);
    const nextSlot = this.activeBgSlot === 'a' ? 'b' : 'a';
    const otherSlot = nextSlot === 'a' ? 'b' : 'a';
    const nextImg = document.getElementById(`stage_bg_${nextSlot}`);
    const otherImg = document.getElementById(`stage_bg_${otherSlot}`);
    const commit = () => {
      if (this._bgSerial !== serial) return;
      nextImg.classList.add('active');
      otherImg.classList.remove('active');
      this.activeBgSlot = nextSlot;
    };
    nextImg.onload = commit;
    nextImg.src = url;
    if (nextImg.complete && nextImg.naturalWidth > 0) commit();
  }

  _bindAnchorLiveChannel() {
    if (typeof BroadcastChannel === 'function') {
      try {
        this._anchorChannel = new BroadcastChannel('concafe_video_anchors');
        this._anchorChannel.onmessage = (ev) => {
          if (ev.data && ev.data.videos) {
            this.videoAnchorsMap = { ...DEFAULT_VIDEO_ANCHORS.videos, ...ev.data.videos };
            this.reflowActiveVideos();
          }
        };
      } catch {
        // Ignore unsupported BroadcastChannel
      }
    }
  }

  /**
   * Resolves the normalized multi-aspect-ratio framing entry for any character video
   * from `video_anchors.json` (editable in `/editor.html`), live Shape Detection API, or `face_bounds` fallback.
   */
  resolveVideoEntry(relVideo, faceBounds) {
    const clean = (relVideo || '').replace(/^\.?\/+/, '');
    const raw =
      (this.videoAnchorsMap && this.videoAnchorsMap[clean]) ||
      (this._detectedAnchors && this._detectedAnchors[clean]) ||
      DEFAULT_VIDEO_ANCHORS.videos[clean] ||
      null;
    return normalizeEntry(raw, faceBounds);
  }

  async detectFaceAnchorLive(videoEl, relVideo) {
    const clean = (relVideo || '').replace(/^\.?\/+/, '');
    if (!clean || (this.videoAnchorsMap && this.videoAnchorsMap[clean]) || typeof window.FaceDetector !== 'function') return;
    this._detectedAnchors = this._detectedAnchors || {};
    if (this._detectedAnchors[clean] || videoEl.videoWidth <= 0) return;
    try {
      const detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 2 });
      const faces = await detector.detect(videoEl);
      if (faces && faces.length > 0) {
        const box = faces[0].boundingBox;
        const ax = clamp((box.x + box.width * 0.5) / videoEl.videoWidth, 0.2, 0.8);
        const ay = clamp((box.y + box.height * 0.5) / videoEl.videoHeight, 0.1, 0.5);
        this._detectedAnchors[clean] = normalizeEntry({ anchorX: ax, anchorY: ay });
        this.reflowActiveVideos();
      }
    } catch {
      // Shape Detection API disabled or unsupported; fallback anchor remains active
    }
  }

  /**
   * Positions a 16:9 character MP4 using the multi-aspect-ratio anchor & scale config (`video_anchors.json`).
   */
  frameVideoToFace(videoEl, faceBounds, relVideo = '') {
    if (!videoEl) return;
    const shell = document.getElementById('phone_shell');
    const W = (shell && shell.clientWidth) || window.innerWidth || 390;
    const H = (shell && shell.clientHeight) || window.innerHeight || 844;

    let hudBottom = 136;
    if (this.screen === 'lounge') {
      const lHud = document.getElementById('lounge_hud');
      if (lHud && shell) {
        const hr = lHud.getBoundingClientRect();
        const sr = shell.getBoundingClientRect();
        if (hr.height > 0) hudBottom = Math.max(120, hr.bottom - sr.top);
      }
    } else {
      hudBottom = 52;
    }

    const entry = this.resolveVideoEntry(relVideo, faceBounds);
    const aspect =
      videoEl.videoWidth > 0 && videoEl.videoHeight > 0 ? videoEl.videoWidth / videoEl.videoHeight : 16 / 9;
    const box = computeVideoBox({
      entry,
      W,
      H,
      hudBottom,
      videoAspect: aspect,
    });

    videoEl.style.width = `${box.width}px`;
    videoEl.style.height = `${box.height}px`;
    videoEl.style.left = `${box.left}px`;
    videoEl.style.top = `${box.top}px`;
  }

  reflowActiveVideos() {
    for (const id of ['video_idle', 'video_a', 'video_b', 'video_react', 'album_replay_video']) {
      const v = document.getElementById(id);
      if (v && v._relVideo) {
        this.frameVideoToFace(v, v._faceBounds || null, v._relVideo);
      }
    }
  }

  unlockVideoElements() {
    if (this._videosUnlocked) return;
    this._videosUnlocked = true;
    for (const id of ['video_idle', 'video_a', 'video_b', 'video_react', 'album_replay_video']) {
      const v = document.getElementById(id);
      if (!v) continue;
      v.muted = true;
      v.playsInline = true;
      try {
        const p = v.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (!v._keepPlaying) v.pause();
          }).catch(() => {});
        }
      } catch {
        // Ignore empty-src unlock error
      }
    }
  }

  resolveVideoSrc(relPath) {
    const clean = (relPath || '').replace(/^\.?\/+/, '');
    if (this.videoBlobCache.has(clean)) return this.videoBlobCache.get(clean);
    return './' + clean;
  }

  collectCastVideos(castId) {
    const cast = this.master?.Characters?.[castId];
    if (!cast) return [];
    const set = new Set();
    const add = (p) => {
      if (!p) return;
      const clean = p.replace(/^\.?\/+/, '');
      if (clean.endsWith('.mp4') && this.hasAsset(clean)) set.add(clean);
    };
    add(cast.idle_video);
    add(cast.after_h_video);
    add(cast.smile_video);
    add(cast.blush_video);
    add(cast.chuckle_video);
    add(cast.epilogue_video);
    for (const rv of cast.reaction_videos || []) add(rv);
    for (const cs of Object.values(this.master.CastStates || {})) {
      if (cs.character_id === castId) {
        add(cs.video);
        add(cs.aroused_video);
        add(cs.intro_video);
        add(cs.climax_video);
        add(cs.climax_followup_video);
        add(cs.climax_alt_video);
      }
    }
    for (const card of Object.values(this.master.Cards || {})) {
      if ((card.character_ids || []).includes(castId)) add(card.video);
    }
    return Array.from(set);
  }

  async preloadCastVideos(castId) {
    if (!castId || this.preloadedCasts.has(castId)) return;
    const allVideos = this.collectCastVideos(castId);
    const pending = allVideos.filter((rel) => !this.videoBlobCache.has(rel));
    if (pending.length === 0) {
      this.preloadedCasts.add(castId);
      return;
    }

    const cast = this.master.Characters[castId];
    const overlay = document.getElementById('video_preload_overlay');
    const avaEl = document.getElementById('preload_avatar');
    const titleEl = document.getElementById('preload_title');
    const subEl = document.getElementById('preload_sub');
    const fillEl = document.getElementById('preload_bar_fill');
    const cntEl = document.getElementById('preload_count');
    const pctEl = document.getElementById('preload_pct');

    const [c1, c2, crest] = CAFE_THEMES[cast?.shop_id] || CAFE_THEMES.milky;
    const hasPort = cast && this.hasAsset(cast.portrait);
    avaEl.style.background = `linear-gradient(135deg,${c1},${c2})`;
    avaEl.innerHTML = hasPort ? `<img src="./${cast.portrait}" alt="" />` : `<span>${crest}</span>`;
    titleEl.textContent = this.t(`正在准备 ${cast?.name || ''} 的专属包厢…`, `${cast?.name || ''}のテーブルを準備中…`);
    subEl.textContent = this.t(
      '首次聊天正在预下载动态视频，确保切换与互动全程零卡顿',
      '初回トーク用の動画を読み込んでいます。切り替えが快適になります'
    );

    const totalFiles = pending.length;
    let finishedFiles = 0;
    const fileFractions = new Array(totalFiles).fill(0);

    const updateUi = () => {
      const sumFrac = fileFractions.reduce((a, b) => a + b, 0);
      const pct = clamp(Math.round((sumFrac / totalFiles) * 100), 0, 100);
      fillEl.style.width = `${pct}%`;
      cntEl.textContent = `${finishedFiles} / ${totalFiles}`;
      pctEl.textContent = `${pct}%`;
    };
    updateUi();
    overlay.classList.remove('hidden');

    let nextIndex = 0;
    const workerCount = Math.min(3, totalFiles);
    const downloadOne = async (idx) => {
      const rel = pending[idx];
      try {
        const res = await fetch('./' + rel);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const contentLen = Number(res.headers.get('content-length') || 0);
        if (res.body && contentLen > 0) {
          const reader = res.body.getReader();
          const chunks = [];
          let received = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            received += value.byteLength;
            fileFractions[idx] = clamp(received / contentLen, 0, 0.99);
            updateUi();
          }
          const blob = new Blob(chunks, { type: 'video/mp4' });
          this.videoBlobCache.set(rel, URL.createObjectURL(blob));
        } else {
          const buf = await res.arrayBuffer();
          const blob = new Blob([buf], { type: 'video/mp4' });
          this.videoBlobCache.set(rel, URL.createObjectURL(blob));
        }
      } catch (err) {
        console.warn('Video preload fallback to direct stream:', rel, err);
      } finally {
        fileFractions[idx] = 1;
        finishedFiles += 1;
        updateUi();
      }
    };

    const workers = Array.from({ length: workerCount }, async () => {
      while (nextIndex < totalFiles) {
        const current = nextIndex++;
        await downloadOne(current);
      }
    });

    await Promise.all(workers);
    this.preloadedCasts.add(castId);
    await new Promise((r) => setTimeout(r, 140));
    overlay.classList.add('hidden');
  }

  async safePlayVideo(videoEl, wantAudio, volume) {
    if (!videoEl) return false;
    videoEl.volume = clamp(volume, 0, 1);
    videoEl.muted = !wantAudio;
    try {
      await videoEl.play();
      if (!videoEl.paused) return true;
    } catch {
      // Mobile Safari / Android Chrome blocked unmuted async play; retry muted immediately so video never freezes
    }
    try {
      videoEl.muted = true;
      await videoEl.play();
      return !videoEl.paused;
    } catch {
      return false;
    }
  }

  waitVideoReady(videoEl, timeoutMs = 2200) {
    if (videoEl.readyState >= 3) return Promise.resolve(true);
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        videoEl.removeEventListener('canplay', onReady);
        videoEl.removeEventListener('loadeddata', onReady);
        videoEl.removeEventListener('error', onErr);
        clearTimeout(timer);
        resolve(ok);
      };
      const onReady = () => done(true);
      const onErr = () => done(false);
      videoEl.addEventListener('canplay', onReady, { once: true });
      videoEl.addEventListener('loadeddata', onReady, { once: true });
      videoEl.addEventListener('error', onErr, { once: true });
      const timer = setTimeout(() => done(videoEl.readyState >= 2), timeoutMs);
    });
  }

  // ─── 1:1 game.luau 4-Node Video Director (idle_floor + scene_a + scene_b + smile_react) ───
  _emptySlotState() {
    return {
      pending: false,
      active: false,
      ending: false,
      hold: false,
      started: 0,
      fadeIn: 0,
      fadeOut: 0,
      fadeDur: 0.3,
      volume: 0.55,
      currentRel: '',
      loopRel: '',
      queue: [],
      faceBounds: null,
      serial: 0,
    };
  }

  markVideoSeen(castId, relPath) {
    if (!castId || !relPath || !this.state) return;
    const clean = relPath.replace(/^\.?\/+/, '');
    if (!clean.endsWith('.mp4')) return;
    const record = Rules.character(this.state, castId);
    const flag = 'album_video:' + clean;
    if (!Rules.has_flag(record, flag)) {
      Rules.grant_flag(record, flag);
      this.save();
    }
  }

  ensureVideoTicker() {
    if (this._videoTickerRaf) return;
    let lastTs = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      this._tickVideoDirector(now / 1000, dt);
      if (!document.getElementById('char_stage')?.classList.contains('hidden')) {
        this._videoTickerRaf = requestAnimationFrame(tick);
      } else {
        this._videoTickerRaf = 0;
      }
    };
    this._videoTickerRaf = requestAnimationFrame(tick);
  }

  _syncSceneFocusClass() {
    const shell = document.getElementById('phone_shell');
    const skipBtn = document.getElementById('btn_intro_skip');
    const holding = Boolean(this._firstLoopHold || this._introMode);
    if (shell) shell.classList.toggle('scene-focus', holding && this.screen === 'lounge');
    if (skipBtn) {
      skipBtn.textContent = `${this.t('跳过演出', 'スキップ')} ⏭`;
      skipBtn.classList.toggle('hidden', !(this._introMode && this.screen === 'lounge'));
    }
  }

  skipIntroOrHold() {
    if (this._introMode) {
      const im = this._introMode;
      this._introMode = null;
      const v = document.getElementById(`video_${im.slot}`);
      const s = this.scenes[im.slot];
      if (v && s && im.loop) {
        s.queue = [];
        s.currentRel = im.loop;
        v.onended = null;
        v.loop = true;
        this._attachAndPlayVideo(v, im.loop, s.faceBounds, this.audio.enabled, s.volume);
      }
      const cb = im.onIntroDone;
      this._syncSceneFocusClass();
      if (cb) cb();
      if (im.isTake) this.applyStateVideo(false);
      return;
    }
    if (this._firstLoopHold) {
      this._firstLoopHold = null;
      this._syncSceneFocusClass();
    }
  }

  async _attachAndPlayVideo(videoEl, relPath, faceBounds, wantAudio, volume) {
    if (!videoEl || !relPath) return false;
    const clean = relPath.replace(/^\.?\/+/, '');
    videoEl._relVideo = clean;
    videoEl._faceBounds = faceBounds;
    videoEl._keepPlaying = true;
    this.frameVideoToFace(videoEl, faceBounds, clean);
    const targetSrc = this.resolveVideoSrc(clean);
    if (videoEl.getAttribute('data-clean-key') !== clean) {
      videoEl.setAttribute('data-clean-key', clean);
      videoEl.src = targetSrc;
      videoEl.load();
    }
    const ready = await this.waitVideoReady(videoEl, 2200);
    if (videoEl.getAttribute('data-clean-key') !== clean) return false;
    this.frameVideoToFace(videoEl, faceBounds, clean);
    this.detectFaceAnchorLive(videoEl, clean);
    return ready && (await this.safePlayVideo(videoEl, wantAudio, volume));
  }

  prepareIdleFloor(castId) {
    const cast = this.master?.Characters?.[castId];
    const idleV = document.getElementById('video_idle');
    if (!cast || !idleV || !cast.idle_video || !this.hasAsset(cast.idle_video)) return;
    const clean = cast.idle_video.replace(/^\.?\/+/, '');
    if (this.idleFloorPath === clean && idleV.getAttribute('data-clean-key') === clean) {
      if (idleV.paused && !this._restroomAway) {
        this.safePlayVideo(idleV, this.audio.enabled, (cast.idle_volume ?? 0.55) * 0.65);
      }
      return;
    }
    this.idleFloorPath = clean;
    this.idleFloorPending = true;
    idleV.style.opacity = '0';
    idleV.loop = true;
    this._attachAndPlayVideo(idleV, clean, cast.face_bounds, this.audio.enabled, (cast.idle_volume ?? 0.55) * 0.65);
  }

  /**
   * 1:1 port of `dismiss_smile()` (game.luau:814):
   * Smoothly fades out active smile/reaction over 0.26s instead of hard cutting, or aborts pending reaction immediately.
   */
  dismissSmile() {
    const rv = document.getElementById('video_react');
    const sm = this.smileState;
    sm.serial += 1;
    if (!rv) return;
    if (sm.active && !sm.ending) {
      sm.ending = true;
      sm.fadeOut = performance.now() / 1000;
    } else if (!sm.active) {
      sm.pending = false;
      rv._keepPlaying = false;
      rv.pause();
      rv.style.opacity = '0';
    }
  }

  stopReactionVideo() {
    this.smileState.serial += 1;
    this.smileState.pending = false;
    this.smileState.active = false;
    this.smileState.ending = false;
    const rv = document.getElementById('video_react');
    if (!rv) return;
    rv._keepPlaying = false;
    rv.pause();
    rv.style.opacity = '0';
  }

  /**
   * 1:1 port of `play_reaction` & `play_smile` (game.luau:797–830):
   * Anti-repeat candidate selection from `cast.reaction_videos`, 0.16s fade-in, and -0.35s pre-end 0.26s dissolve-out.
   */
  playReaction(appeal = 0, lewd = false) {
    if (!this.state?.visit_active) return;
    const castId = this.state.visit_character;
    const record = Rules.character(this.state, castId);
    const kind = Rules.reaction_kind(this.master, record, appeal, Boolean(lewd), Math.random());
    this.playReactionVideo(castId, kind);
  }

  playReactionVideo(castId, kind = 'smile') {
    const cast = this.master?.Characters?.[castId];
    if (!cast) return;
    let preferred = '';
    if (kind === 'blush' && cast.blush_video && this.hasAsset(cast.blush_video)) preferred = cast.blush_video;
    else if (kind === 'chuckle' && cast.chuckle_video && this.hasAsset(cast.chuckle_video)) preferred = cast.chuckle_video;

    let pool = [];
    if (preferred) {
      pool = [preferred];
    } else {
      pool = (cast.reaction_videos || []).filter((p) => this.hasAsset(p));
      if (pool.length === 0 && cast.smile_video && this.hasAsset(cast.smile_video)) pool = [cast.smile_video];
    }
    if (pool.length === 0) return;

    const nonRepeat = pool.filter((c) => c !== this.smileState.last);
    const choices = nonRepeat.length > 0 ? nonRepeat : pool;
    const picked = choices[Math.floor(Math.random() * choices.length)].replace(/^\.?\/+/, '');

    const rv = document.getElementById('video_react');
    if (!rv) return;
    const face = cast.face_bounds || [0.22, 0, 0.6, 0.44];
    const now = performance.now() / 1000;
    const rSerial = ++this.smileState.serial;

    rv.pause();
    rv.style.opacity = '0';
    rv.loop = false;
    rv.currentTime = 0;

    this.smileState = {
      pending: true,
      active: false,
      ending: false,
      started: now,
      fadeIn: now,
      fadeOut: 0,
      last: picked,
      lastCheckTime: -1,
      stuckFrames: 0,
      serial: rSerial,
    };

    const stage = document.getElementById('char_stage');
    stage.classList.remove('hidden');
    this.ensureVideoTicker();

    (async () => {
      // Force reload/rewind if playing same reaction clip file again
      if (rv.getAttribute('data-clean-key') === picked) {
        rv.currentTime = 0;
        this.frameVideoToFace(rv, face, picked);
        const ok = await this.safePlayVideo(rv, this.audio.enabled, (cast.reaction_volume ?? 0.7) * 0.65);
        if (this.smileState.serial !== rSerial) return;
        if (!ok) this.stopReactionVideo();
      } else {
        const ok = await this._attachAndPlayVideo(rv, picked, face, this.audio.enabled, (cast.reaction_volume ?? 0.7) * 0.65);
        if (this.smileState.serial !== rSerial) return;
        if (!ok) this.stopReactionVideo();
      }
    })();
  }

  _stopSlot(slot) {
    const v = document.getElementById(`video_${slot}`);
    if (v) {
      v._keepPlaying = false;
      v.onended = null;
      v.pause();
      v.style.opacity = '0';
    }
    this.scenes[slot] = this._emptySlotState();
  }

  _endSlot(slot, replacedBy) {
    const s = this.scenes[slot];
    if (s.active) {
      // "a" draws under "b": when "b" takes over, "a" holds 100% opaque until "b" covers it (zero background bleed!)
      s.ending = true;
      s.fadeOut = performance.now() / 1000;
      s.hold = replacedBy === 'b';
    } else {
      this._stopSlot(slot);
    }
  }

  /**
   * 1:1 port of `play_scene` (game.luau:847–877):
   * Alternates between slots `a` (under) and `b` (over), supporting `[intro -> followup -> loop]` chains.
   */
  playSceneChain({ loop, intro = '', followup = '', isTake = false, volume = 0.55, faceBounds = null, onIntroDone = null }, resume = false) {
    const cleanLoop = (loop || '').replace(/^\.?\/+/, '');
    if (!cleanLoop || !this.hasAsset(cleanLoop)) return;

    const cleanIntro = !resume && intro && this.hasAsset(intro) ? intro.replace(/^\.?\/+/, '') : '';
    const cleanFollow = !resume && followup && this.hasAsset(followup) ? followup.replace(/^\.?\/+/, '') : '';

    const nextSlot = this.sceneSlot === 'a' ? 'b' : 'a';
    const v = document.getElementById(`video_${nextSlot}`);
    if (!v) return;

    if (this.sceneSlot) this._endSlot(this.sceneSlot, nextSlot);

    const queue = [];
    let firstClip = cleanLoop;
    if (cleanIntro) {
      firstClip = cleanIntro;
      if (cleanFollow) queue.push({ rel: cleanFollow, isLoop: false });
      queue.push({ rel: cleanLoop, isLoop: true });
      this._introMode = { slot: nextSlot, loop: cleanLoop, isTake, started: performance.now() / 1000, onIntroDone };
    } else {
      this._introMode = null;
    }

    const now = performance.now() / 1000;
    const slotSerial = (this.scenes[nextSlot]?.serial || 0) + 1;
    // When "a" (under) replaces active "b" (over), "a" snaps to opacity=1 underneath while "b" fades 1->0 over 0.3s
    const fadeDur = nextSlot === 'a' && this.scenes.b.active ? 0 : 0.3;

    this.scenes[nextSlot] = {
      pending: true,
      active: false,
      ending: false,
      hold: false,
      started: now,
      fadeIn: now,
      fadeOut: 0,
      fadeDur,
      volume,
      currentRel: firstClip,
      loopRel: cleanLoop,
      queue,
      faceBounds,
      serial: slotSerial,
    };
    this.sceneSlot = nextSlot;
    this._syncSceneFocusClass();

    v.pause();
    v.style.opacity = '0';
    v.loop = queue.length === 0;

    const advanceChain = () => {
      const curS = this.scenes[nextSlot];
      if (!curS || curS.serial !== slotSerial || this.sceneSlot !== nextSlot) return;
      if (curS.queue.length === 0) return;
      const nxt = curS.queue.shift();
      curS.currentRel = nxt.rel;
      v.loop = Boolean(nxt.isLoop);
      if (v.loop) v.onended = null;
      this.markVideoSeen(this.state?.visit_character, nxt.rel);
      this._attachAndPlayVideo(v, nxt.rel, faceBounds, this.audio.enabled, volume);
      if (curS.queue.length === 0 && this._introMode && this._introMode.slot === nextSlot) {
        const im = this._introMode;
        this._introMode = null;
        this._syncSceneFocusClass();
        if (im.onIntroDone) im.onIntroDone();
        if (im.isTake) this.applyStateVideo(false);
      }
    };
    v.onended = queue.length > 0 ? advanceChain : null;

    this.ensureVideoTicker();
    (async () => {
      const ok = await this._attachAndPlayVideo(v, firstClip, faceBounds, this.audio.enabled, volume);
      if (this.scenes[nextSlot]?.serial !== slotSerial) return;
      if (!ok) {
        // Fallback directly to loop if intro failed, or hide slot gracefully
        if (queue.length > 0) advanceChain();
      }
    })();
  }

  _tickVideoDirector(clock, dt) {
    const castId = this.state?.visit_character;
    const cast = this.master?.Characters?.[castId];
    const soundGain = this.audio.enabled ? 1 : 0;

    if (this._restroomAway) {
      for (const id of ['video_idle', 'video_a', 'video_b', 'video_react']) {
        const v = document.getElementById(id);
        if (v && !v.paused) v.pause();
      }
      return;
    }

    // 1. Update scene slots a & b (exact game.luau:4842–4879 logic)
    let covered = false;
    let topOpacity = 0;

    for (const slot of ['a', 'b']) {
      const v = document.getElementById(`video_${slot}`);
      const s = this.scenes[slot];
      if (!v || !s) continue;

      if (s.pending && !v.paused && v.readyState >= 2 && (v.currentTime > 0.02 || clock - s.started > 0.22)) {
        s.pending = false;
        s.active = true;
        s.fadeIn = clock;
        this.markVideoSeen(castId, s.currentRel);
      }

      if (!s.active) {
        v.volume = 0;
        continue;
      }

      const otherSlot = slot === 'a' ? 'b' : 'a';
      const otherS = this.scenes[otherSlot];
      const otherV = document.getElementById(`video_${otherSlot}`);
      const otherOp = otherV ? parseFloat(otherV.style.opacity || '0') : 0;

      let audioLevel = parseFloat(v.style.opacity || '0');

      if (s.ending && s.hold) {
        // Hold opaque under incoming slot "b" so idle/background never bleeds through!
        v.style.opacity = '1';
        audioLevel = clamp(1 - otherOp, 0, 1);
        if (otherS.active && !otherS.ending && otherOp >= 0.995) {
          this._stopSlot(slot);
          audioLevel = 0;
        } else if (!otherS.active && !otherS.pending) {
          s.hold = false;
          s.fadeOut = clock;
        }
      } else if (s.ending) {
        const op = clamp(1 - (clock - s.fadeOut) / 0.3, 0, 1);
        v.style.opacity = op.toFixed(3);
        audioLevel = op;
        if (op <= 0.001) {
          this._stopSlot(slot);
          audioLevel = 0;
        }
      } else {
        const op = s.fadeDur <= 0 ? 1 : clamp((clock - s.fadeIn) / s.fadeDur, 0, 1);
        v.style.opacity = op.toFixed(3);
        audioLevel = op;
        if (op >= 0.995) covered = true;
      }

      if (s.active) {
        if (!v.muted) v.volume = clamp((s.volume || 0.55) * 0.65 * audioLevel * soundGain, 0, 1);
        const curOp = parseFloat(v.style.opacity || '0');
        if (curOp > topOpacity) topOpacity = curOp;
      }
    }

    // 2. Update Layer 0 idle_video floor (rests/pauses automatically when covered === true to save mobile GPU!)
    const idleV = document.getElementById('video_idle');
    if (idleV && this.idleFloorPath) {
      if (this.idleFloorPending && !idleV.paused && idleV.readyState >= 2 && idleV.currentTime > 0.02) {
        this.idleFloorPending = false;
        idleV.style.opacity = '1';
      }
      if (covered) {
        if (!idleV.paused) idleV.pause();
      } else if (this.screen === 'lounge' && idleV.paused && idleV.getAttribute('src')) {
        this.safePlayVideo(idleV, this.audio.enabled, (cast?.idle_volume ?? 0.55) * 0.65);
      }
      if (!idleV.muted) {
        idleV.volume = clamp((cast?.idle_volume ?? 0.55) * 0.65 * (1 - topOpacity) * soundGain, 0, 1);
      }
    }

    // 3. Update first_loop immersive showcase hold (game.luau:934–950)
    if (this._firstLoopHold) {
      const h = this._firstLoopHold;
      const v = document.getElementById(`video_${h.slot}`);
      if (!v || this.screen !== 'lounge' || this.sceneSlot !== h.slot) {
        this._firstLoopHold = null;
        this._syncSceneFocusClass();
      } else if (!this._introMode && !v.paused && dt > 0) {
        h.elapsed += dt;
        const pos = v.currentTime || 0;
        const len = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 8;
        const wrapped = (h.lastPos > 0.5 && pos < h.lastPos - 0.5) || pos >= len - 0.06 || h.elapsed > len + 1.0;
        h.lastPos = pos;
        if (wrapped) {
          this._firstLoopHold = null;
          this._syncSceneFocusClass();
        }
      }
    }

    // 4. Update Layer 3 smile_video reaction (0.16s fade-in, -0.35s early pre-end 0.26s dissolve-out!)
    const rv = document.getElementById('video_react');
    const sm = this.smileState;
    if (rv && (sm.pending || sm.active)) {
      if (sm.pending) {
        if (!rv.paused && rv.readyState >= 2 && (rv.currentTime > 0.02 || clock - sm.started > 0.22)) {
          sm.pending = false;
          sm.active = true;
          sm.fadeIn = clock;
        } else if (clock - sm.started > 1.3) {
          // Never reveal a stuck unplayable reaction clip
          this.stopReactionVideo();
        }
      }
      if (sm.active) {
        if (!sm.ending) {
          const dur = Number.isFinite(rv.duration) && rv.duration > 0 ? rv.duration : 0;
          const nearEnd = dur > 0.45 && rv.currentTime >= dur - 0.35;
          // Frame-freeze watchdog while active
          let frozen = false;
          if (Math.abs(rv.currentTime - (sm.lastCheckTime ?? -1)) < 0.002) {
            sm.stuckFrames = (sm.stuckFrames || 0) + 1;
            if (sm.stuckFrames > 24) frozen = true;
          } else {
            sm.stuckFrames = 0;
            sm.lastCheckTime = rv.currentTime;
          }
          if (rv.paused || rv.ended || nearEnd || frozen) {
            sm.ending = true;
            sm.fadeOut = clock;
          }
        }
        const op = sm.ending
          ? clamp(1 - (clock - sm.fadeOut) / 0.26, 0, 1)
          : clamp((clock - sm.fadeIn) / 0.16, 0, 1);
        rv.style.opacity = op.toFixed(3);
        if (!rv.muted) {
          rv.volume = clamp((cast?.reaction_volume ?? 0.7) * 0.65 * op * soundGain, 0, 1);
        }
        if (sm.ending && op <= 0.001) {
          this.stopReactionVideo();
        }
      }
    }
  }

  /**
   * 1:1 port of `state_visual` + `apply_state_video` (game.luau:975–993)
   */
  getStateVisual(castId, stateId) {
    const cast = this.master?.Characters?.[castId];
    const stObj = this.master?.States?.[stateId] || this.master?.States?.idle || { id: 'idle', kind: 'clothed' };
    const cs = this.master?.CastStates?.[`${castId}_${stObj.id}`] || {};
    const record = Rules.character(this.state, castId);
    const level = Math.max(Rules.arousal_stage(record), stObj.level_floor || 0);
    const useAroused = stObj.id === 'idle' && level >= 2 && cs.aroused_video && this.hasAsset(cs.aroused_video);
    const video = useAroused ? cs.aroused_video : cs.video || cast?.idle_video || '';
    return { stObj, cs, level, video };
  }

  applyStateVideo(resume = false, intro = '', followup = '', onIntroDone = null) {
    if (!this.state?.visit_active || this._restroomAway || this._deferredUndress) return;
    const castId = this.state.visit_character;
    const stateId = this.state.visit_state_id || 'idle';
    this.showCharacterStage(castId, stateId, null, { resume, intro, followup, onIntroDone });
  }

  playTakeVideo(takePath, beforeState) {
    if (!this.state?.visit_active || this._restroomAway || !takePath || !this.hasAsset(takePath)) return;
    const castId = this.state.visit_character;
    const cast = this.master.Characters[castId];
    const cs = this.master.CastStates[`${castId}_${beforeState.id}`] || {};
    const loopVid = (cs.video && this.hasAsset(cs.video) ? cs.video : cast?.idle_video) || '';
    if (!loopVid || !this.hasAsset(loopVid)) return;
    this.sceneVideoNow = loopVid.replace(/^\.?\/+/, '');
    this.dismissSmile();
    this.playSceneChain({
      loop: loopVid,
      intro: takePath,
      isTake: true,
      volume: cs.video_volume ?? cast?.idle_volume ?? 0.65,
      faceBounds: cs.face_bounds || cast?.face_bounds || [0.22, 0, 0.6, 0.44],
    });
  }

  setRestroomAway(away) {
    this._restroomAway = Boolean(away);
    const stage = document.getElementById('char_stage');
    if (!stage) return;
    if (this._restroomAway) {
      // Pause videos in place without unloading src (game.luau:4881)
      stage.classList.add('restroom-away');
      for (const id of ['video_idle', 'video_a', 'video_b', 'video_react']) {
        const v = document.getElementById(id);
        if (v && !v.paused) v.pause();
      }
    } else {
      stage.classList.remove('restroom-away');
      const activeV = this.sceneSlot ? document.getElementById(`video_${this.sceneSlot}`) : null;
      if (activeV && activeV.getAttribute('src') && activeV.paused) {
        const s = this.scenes[this.sceneSlot];
        this.safePlayVideo(activeV, this.audio.enabled, (s?.volume ?? 0.55) * 0.65);
      }
      this.ensureVideoTicker();
    }
  }

  showCharacterStage(castId, stateId = 'idle', explicitVideo = null, opts = {}) {
    const stage = document.getElementById('char_stage');
    stage.classList.remove('hidden');
    stage.classList.remove('restroom-away');
    this._restroomAway = false;

    const cast = this.master.Characters[castId];
    if (!cast) return;

    const { stObj, cs, level, video } = this.getStateVisual(castId, stateId);
    const relVideo = explicitVideo || video;

    // Arousal pink aura intensity
    const aura = document.getElementById('arousal_aura_overlay');
    aura.style.opacity = (Deck.level(Rules.character(this.state, castId), stObj) * 0.22).toFixed(2);

    const fbEl = document.getElementById('char_fallback');

    if (relVideo && this.hasAsset(relVideo)) {
      fbEl.classList.add('hidden');
      this.prepareIdleFloor(castId);

      const cleanKey = relVideo.replace(/^\.?\/+/, '');
      const face = cs.face_bounds || cast.face_bounds || [0.22, 0, 0.6, 0.44];
      const hasIntro = !opts.resume && opts.intro && this.hasAsset(opts.intro);

      if (this.sceneVideoNow === cleanKey && !hasIntro && this.sceneSlot && this.scenes[this.sceneSlot]?.active) {
        const curV = document.getElementById(`video_${this.sceneSlot}`);
        if (curV) {
          this.frameVideoToFace(curV, face, cleanKey);
          if (curV.paused) {
            this.safePlayVideo(curV, this.audio.enabled, (cs.video_volume ?? cast.idle_volume ?? 0.55) * 0.65);
          }
        }
        this.ensureVideoTicker();
        return;
      }

      this.sceneVideoNow = cleanKey;
      this.dismissSmile();
      this.playSceneChain(
        {
          loop: cleanKey,
          intro: opts.intro || '',
          followup: opts.followup || '',
          volume: cs.video_volume ?? cast.idle_volume ?? 0.55,
          faceBounds: face,
          onIntroDone: opts.onIntroDone || null,
        },
        Boolean(opts.resume)
      );
    } else {
      // Boutique Portrait Card Stage for non-trial casts / excluded H-poses
      this.stopReactionVideo();
      this._stopSlot('a');
      this._stopSlot('b');
      this.sceneSlot = '';
      this.sceneVideoNow = '';
      const idleV = document.getElementById('video_idle');
      if (idleV) {
        idleV.pause();
        idleV.style.opacity = '0';
      }
      const [c1, c2, crest] = CAFE_THEMES[cast.shop_id] || CAFE_THEMES.milky;
      const hasPort = this.hasAsset(cast.portrait);
      const shopName = this.master.Shops[cast.shop_id]?.name || '';
      const lv = Deck.level(Rules.character(this.state, castId), stObj);
      fbEl.classList.remove('hidden');
      fbEl.innerHTML = `
        <div class="boutique-card">
          <div class="boutique-avatar" style="background:linear-gradient(135deg,${c1},${c2})">
            ${hasPort ? `<img src="./${cast.portrait}" alt="" />` : `<span>${crest}</span>`}
          </div>
          <span class="eyebrow">${shopName}</span>
          <h3 style="font-size:21px;margin:2px 0">${cast.name}</h3>
          <span class="tag-chip">${cast.tagline || ''}</span>
          <div><span class="boutique-pose-badge">✦ ${stObj.name || stObj.label || stateId} · ${Deck.level_label(lv, this.master)}</span></div>
          <p class="boutique-sub">${cast.description || ''}</p>
        </div>
      `;
    }
  }

  hideCharacterStage() {
    this._introMode = null;
    this._firstLoopHold = null;
    this._deferredUndress = null;
    this._restroomAway = false;
    this._syncSceneFocusClass();
    this.stopReactionVideo();
    this._stopSlot('a');
    this._stopSlot('b');
    this.sceneSlot = '';
    this.sceneVideoNow = '';
    this.idleFloorPath = '';
    const stage = document.getElementById('char_stage');
    stage.classList.add('hidden');
    stage.classList.remove('restroom-away');
    for (const id of ['video_idle', 'video_a', 'video_b', 'video_react']) {
      const v = document.getElementById(id);
      if (!v) continue;
      v._keepPlaying = false;
      v.pause();
      v.style.opacity = '0';
      if (v.getAttribute('src')) {
        v.removeAttribute('src');
        v.removeAttribute('data-clean-key');
        v.load();
      }
    }
  }

  // ─── HUD & Navigation ─────────────────────────────────────────────────────
  applyStaticTranslations() {
    document.getElementById('btn_lang_toggle').textContent = this.lang === 'zh' ? '中' : '日';
    document.getElementById('hud_hunger_lbl').textContent = this.t('饱腹', 'お腹');
    document.getElementById('hud_spirit_lbl').textContent = this.t('精神', '精神');
    document.getElementById('lbl_bag').textContent = this.t('背包', '持ち物');
    document.getElementById('lbl_tonight').textContent = this.t('今晚的期待', '今夜の楽しみ');
    document.getElementById('home_headline').textContent = this.t('今天，也从这里开始。', '今日も、ここから。');
    document.getElementById('lbl_go_city').textContent = this.t('出门逛街', '街へ出かける');
    document.getElementById('sub_go_city').textContent = this.t('选一盏灯火，去店里见她', 'あの灯りの先で、会えるかな。');
    document.getElementById('lbl_home_meal').textContent = this.t('饮食·护理', '食事・身支度');
    document.getElementById('sub_home_meal').textContent = this.t('恢复饱腹与精神', 'お腹と心を整える');
    document.getElementById('lbl_home_work').textContent = this.t('去打工', 'バイトに行く');
    document.getElementById('sub_home_work').textContent = this.t('3小时 · 赚取资金', '3時間 · お腹−25/精神−20');
    document.getElementById('lbl_home_rest').textContent = this.t('放松休息', 'ゆっくりする');
    document.getElementById('lbl_home_sleep').textContent = this.t('今天就睡', '今日は眠る');
    document.getElementById('lbl_nav_album').textContent = this.t('相册', 'アルバム');
    document.getElementById('lbl_nav_profile').textContent = this.t('档案', 'プロフィール');
    document.getElementById('lbl_nav_ach').textContent = this.t('成就', '実績');
    document.getElementById('lbl_back_home').textContent = this.t('返回家中', '自宅に戻る');
    document.getElementById('lbl_city_bag').textContent = this.t('随身物品', '持ち物');
    document.getElementById('lbl_back_street').textContent = this.t('返回街道', '通りに戻る');
    document.getElementById('lbl_turns_left').textContent = this.t('剩余回合', '残りターン');
    document.getElementById('lbl_m_love').textContent = this.t('好感', '好感度');
    document.getElementById('lng_water_lbl').textContent = this.t('膀胱', '膀胱');
    document.getElementById('lng_ejac_lbl').textContent = this.t('射精感', '射精感');
    document.getElementById('lbl_dock_order').textContent = this.t('点单', '注文');
    document.getElementById('lbl_dock_gift').textContent = this.t('送礼', '贈りもの');
    const dockBag = document.getElementById('lbl_dock_bag');
    if (dockBag) dockBag.textContent = this.t('背包', '持ち物');
    document.getElementById('lbl_dock_cheki').textContent = this.t('拍立得', 'チェキ');
    document.getElementById('lbl_dock_prof').textContent = this.t('档案', '記録');
    document.getElementById('lbl_dock_leave').textContent = this.t('回家', '帰る');
    document.getElementById('chip_guaranteed').textContent = this.t('✦ 下一张牌必定成功', '✦ 次の一枚は必ず届く');
    document.getElementById('chip_ejac_limit').textContent = this.t('⚡ 已达极限！要射出还是先停下？', '⚡ もう限界…出すか抜くか');
  }

  formatClock(minute) {
    const h = Math.floor(minute / 60);
    const m = minute % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  periodLabel(minute) {
    const p = Rules.home_period(minute);
    const mapZh = { morning: '早晨', day: '白天', evening: '傍晚', night: '夜晚' };
    const mapJa = { morning: '朝', day: '昼', evening: '夕方', night: '夜' };
    return (this.lang === 'ja' ? mapJa : mapZh)[p] || '';
  }

  refreshHud() {
    if (!this.master) return;
    const s = this.state;
    Life.ensure(s);
    Life.expire(s);
    Rules.deliver_messages(s, this.master);

    const dayNum = StoryRules.day(s);
    const dayTxt = Trial.on
      ? `DAY ${s.day}/${Trial.DAYS}`
      : StoryRules.running(s)
        ? `DAY ${dayNum} · ${this.t(`剩${StoryRules.days_left(s)}天`, `残${StoryRules.days_left(s)}日`)}`
        : `DAY ${dayNum}`;
    document.getElementById('hud_day').textContent = dayTxt;
    document.getElementById('hud_clock').textContent = this.formatClock(s.minute);
    document.getElementById('hud_period').textContent = this.periodLabel(s.minute);
    document.getElementById('hud_money').textContent = `¥${(s.money || 0).toLocaleString()}`;

    document.getElementById('hud_hunger_val').textContent = Math.round(s.hunger);
    document.getElementById('hud_hunger_fill').style.width = `${clamp(s.hunger, 0, 100)}%`;
    document.getElementById('hud_spirit_val').textContent = Math.round(s.spirit);
    document.getElementById('hud_spirit_fill').style.width = `${clamp(s.spirit, 0, 100)}%`;

    // Active buffs
    const buffNamesZh = {
      conversation: '会话+8%',
      perfume: '清香+6%',
      alluring_perfume: '魅惑×1.4',
      focus: '擦洗+10%',
      sleep: '安眠+20',
      endurance: '持久×0.5',
      tobacco_smell: '烟味−5%',
    };
    const buffNamesJa = {
      conversation: '会話+8%',
      perfume: '香り+6%',
      alluring_perfume: '魅惑×1.4',
      focus: '集中+10%',
      sleep: '安眠+20',
      endurance: '持久×0.5',
      tobacco_smell: '煙草臭−5%',
    };
    const bMap = this.lang === 'ja' ? buffNamesJa : buffNamesZh;
    const activeBuffs = (s.buffs || []).filter((b) => bMap[b.id] && Life.buff(s, b.id));
    const strip = document.getElementById('hud_buff_strip');
    if (activeBuffs.length > 0) {
      strip.classList.remove('hidden');
      strip.innerHTML = activeBuffs.map((b) => `<span class="buff-tag">✦ ${bMap[b.id]}</span>`).join('');
    } else {
      strip.classList.add('hidden');
    }

    // LIME & Achievement badges
    const unread = Rules.unread_messages(s);
    const limeBadge = document.getElementById('badge_lime');
    if (unread > 0) {
      limeBadge.textContent = unread;
      limeBadge.classList.remove('hidden');
    } else limeBadge.classList.add('hidden');

    const unseenAch = Achievements.data(s).unseen.length;
    const achBadge = document.getElementById('badge_ach');
    if (unseenAch > 0) achBadge.classList.remove('hidden');
    else achBadge.classList.add('hidden');
  }

  showScreen(name) {
    this.screen = name;
    document.querySelectorAll('.screen').forEach((el) => el.classList.remove('active'));
    const target = document.getElementById(`screen_${name}`);
    if (target) target.classList.add('active');
    const shell = document.getElementById('phone_shell');
    if (shell) shell.classList.toggle('in-lounge', name === 'lounge');
    const topHud = document.getElementById('top_hud');
    if (name === 'story' || name === 'arcade') topHud.classList.add('hidden');
    else topHud.classList.remove('hidden');
  }

  navigate(route) {
    this.closeModal();
    if (route === 'home') {
      this.hideCharacterStage();
      Line.tick(this.state, this.master);
      Rules.deliver_messages(this.state, this.master);
      this.scanAchievements();
      this.save();
      this.showScreen('home');
      this.renderHome();
    } else if (route === 'city') {
      this.hideCharacterStage();
      if (!this.state.district_id) this.state.district_id = Life.home_district(this.state, this.master);
      this.showScreen('city');
      this.renderCity();
    } else if (route === 'reception') {
      this.hideCharacterStage();
      this.showScreen('reception');
      this.renderReception();
    } else if (route === 'work') {
      this.hideCharacterStage();
      this.workReturnTo = this.screen === 'city' ? 'city' : 'home';
      this.showScreen('work');
      this.work.open();
    }
    this.refreshHud();
  }

  // ─── Home Screen ──────────────────────────────────────────────────────────
  renderHome() {
    const s = this.state;
    const m = this.master;
    const home = Life.home(s, m);
    const period = Rules.home_period(s.minute);
    this.setBackground(home[period] || home.evening);
    this.audio.playBgm('assets/audio/home.flac');

    document.getElementById('home_addr_tag').textContent = home.name;
    document.getElementById('home_player_name').textContent = s.player_name || this.t('你的名字', 'あなたの名前');

    const focusId = Rules.focus_cast(s, m);
    const cast = m.Characters[focusId];
    const shop = cast ? m.Shops[cast.shop_id] : null;
    const castOff = cast ? Rules.cast_reason(s, m, focusId) : null;
    document.getElementById('home_shift_cast').textContent =
      cast && shop ? `${shop.name} / ${cast.name} · ${castOff || this.t('今日当班中', '本日出勤中')}` : '';

    const rec = cast ? Rules.character(s, focusId) : null;
    document.getElementById('home_note_text').textContent = rec ? Rules.next_goal(m, rec) : this.t('去见那个让我在意的她吧。', '気になるあの子に会いに行こう。');

    const nextRest = Rules.next_home_time(s);
    const restBtn = document.getElementById('btn_home_rest');
    const restSub = document.getElementById('sub_home_rest');
    if (nextRest) {
      restBtn.disabled = false;
      restSub.textContent = `${this.t('至', '')}${this.formatClock(nextRest)} · ${this.t('精神', '精神')}+12`;
    } else {
      restBtn.disabled = true;
      restSub.textContent = this.t('夜已深，准备睡觉吧', 'もう夜更けです');
    }
    document.getElementById('sub_home_sleep').textContent = `${this.t('次日09:00', '翌朝9時')} · ${this.t('精神', '精神')}+${Life.sleep_spirit(s, m)}`;

    // TV Reward Banner
    const tvBanner = document.getElementById('home_tv_banner');
    if (TV.on(s)) {
      tvBanner.classList.remove('hidden');
      document.getElementById('tv_banner_amt').textContent = `¥${TV.reward(s, m).toLocaleString()}`;
    } else {
      tvBanner.classList.add('hidden');
    }
  }

  // ─── City Map & Shops ─────────────────────────────────────────────────────
  renderCity() {
    const s = this.state;
    const m = this.master;
    Life.unlock(s);
    this.setBackground(Life.background(s, m));
    this.audio.playBgm('assets/audio/town.flac');

    const districts = Object.values(m.Districts).sort((a, b) => a.rank - b.rank);
    const tabsEl = document.getElementById('district_tabs');
    tabsEl.innerHTML = districts
      .map((d) => {
        const unlocked = d.rank <= (s.district_unlocked || 1);
        const active = d.id === s.district_id;
        const [hCost, mCost] = Life.travel_cost(s, m, d.id);
        return `
          <button class="dist-tab ${active ? 'active' : ''} ${unlocked ? '' : 'locked'}" data-dist-id="${d.id}">
            ${d.name}
            <small>${active ? this.t('当前所在', '現在地') : unlocked ? `${mCost}m / -${hCost}${this.t('饱腹', '腹')}` : '🔒'}</small>
          </button>
        `;
      })
      .join('');

    tabsEl.querySelectorAll('[data-dist-id]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-dist-id');
        if (id === s.district_id) return;
        const err = Life.travel(s, m, id);
        if (err) {
          this.toast(err);
          this.audio.play('ui_denied');
          return;
        }
        this.audio.play('ui_tap');
        this.save();
        this.refreshHud();
        this.renderCity();
      };
    });

    const curDist = Life.district(s, m);
    document.getElementById('city_subtitle').textContent = `${curDist.name} — ${curDist.subtitle}`;

    const coordsMap = VERTICAL_SHOP_COORDS[curDist.id] || {};
    const shops = Object.values(m.Shops).filter((sh) => sh.available && sh.district_id === curDist.id);
    const mapEl = document.getElementById('city_map_layer');
    mapEl.innerHTML = shops
      .map((sh) => {
        const [vx, vy] = coordsMap[sh.id] || [sh.x || 0.5, sh.y || 0.5];
        const statusErr = Rules.shop_status(s, m, sh.id);
        const isCafe = sh.kind === 'cafe';
        return `
          <button class="city-pin ${isCafe ? 'cafe' : ''} ${statusErr ? 'closed' : ''}" data-shop-id="${sh.id}" style="left:${(vx * 100).toFixed(1)}%;top:${(vy * 100).toFixed(1)}%">
            <span class="city-pin-dot"></span>
            <div class="city-pin-card">
              <span class="city-pin-name">${sh.name}</span>
              <span class="city-pin-sub">${statusErr ? this.t('休息/未营业', '営業時間外') : sh.subtitle || sh.kind}</span>
            </div>
          </button>
        `;
      })
      .join('');

    mapEl.querySelectorAll('[data-shop-id]').forEach((pin) => {
      pin.onclick = () => {
        const shopId = pin.getAttribute('data-shop-id');
        this.openShopFromMap(shopId);
      };
    });
  }

  async openShopFromMap(shopId) {
    const s = this.state;
    const m = this.master;
    const shop = m.Shops[shopId];
    if (!shop) return;
    const closedReason = Rules.shop_status(s, m, shopId);
    if (closedReason) {
      this.toast(`${shop.name}: ${closedReason}`);
      this.audio.play('ui_denied');
      return;
    }
    this.audio.play('ui_confirm');
    if (shop.kind === 'cafe') {
      this.receptionShop = shopId;
      const casts = Rules.cast_ids(m, shopId);
      await Promise.all(casts.map((cid) => this.ensureCastLoaded(cid)));
      this.receptionPicked = casts.find((cid) => !Rules.cast_reason(s, m, cid)) || casts[0] || 'clara';
      this.navigate('reception');
    } else if (shop.kind === 'work') {
      this.navigate('work');
    } else if (shop.kind === 'estate') {
      this.openHousingModal();
    } else {
      this.openStorefrontModal(shopId);
    }
  }

  openStorefrontModal(shopId) {
    const s = this.state;
    const m = this.master;
    const shop = m.Shops[shopId];
    const items = Object.values(m.Items)
      .filter((it) => it.shop_id === shopId)
      .sort((a, b) => (a.order || 0) - (b.order || 0));

    const html = `
      <p style="font-size:12px;color:#dec8d0;margin-bottom:10px">${shop.subtitle || ''} · ${this.t('当前余额', '所持金')}: <strong style="color:var(--gold)">¥${s.money.toLocaleString()}</strong></p>
      <div class="item-card-list">
        ${items
          .map((it) => {
            const isBook = it.kind === 'skill';
            const read = isBook && Rules.book(s, it.id);
            const qty = isBook ? (read ? 1 : 0) : Rules.quantity(s, it.id);
            const rankLocked = it.work_rank && (s.work_rank || 1) < it.work_rank;
            const stockLocked = !Rules.in_stock(s, it);
            const canBuy = !read && !rankLocked && !stockLocked && s.money >= it.price;
            const eff = Life.effect(it, m) || it.description || '';
            const hasImg = this.hasAsset(it.image);
            return `
              <div class="item-row" style="${read || rankLocked || stockLocked ? 'opacity:0.6' : ''}">
                ${hasImg ? `<img class="item-thumb" src="./${it.image}" alt="" />` : `<div class="item-thumb" style="display:flex;align-items:center;justify-content:center;font-size:20px">${isBook ? '📘' : '🎁'}</div>`}
                <div class="item-info">
                  <strong>${it.name} ${!isBook && qty > 0 ? `<span style="font-size:11px;color:#9ef0c0">×${qty}</span>` : ''}</strong>
                  <p>${it.description || ''}</p>
                  <span class="item-effect-tag">${rankLocked ? this.t(`打工段位 ${it.work_rank} 进货`, `バイト段階 ${it.work_rank} で入荷`) : stockLocked ? this.t('达成特定结局/成就后进货', '条件達成で入荷') : eff}</span>
                </div>
                <button class="item-act-btn" data-buy-item="${it.id}" ${canBuy ? '' : 'disabled'}>
                  ${read ? this.t('已读', '読了') : `¥${it.price.toLocaleString()}`}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
    this.openCustomModal(shop.name_en || shop.kind.toUpperCase(), shop.name, html, (body) => {
      body.querySelectorAll('[data-buy-item]').forEach((btn) => {
        btn.onclick = () => {
          const id = btn.getAttribute('data-buy-item');
          const item = m.Items[id];
          const err = Rules.buy(s, m, id);
          if (err) {
            this.toast(err);
            this.audio.play('ui_denied');
            return;
          }
          Achievements.note(s, m, 'buy', { item_id: id, kind: item.kind, price: item.price });
          this.scanAchievements();
          this.audio.play('shop_purchase_el_v1');
          this.toast(`${item.name} ${this.t('购入成功！', 'を購入しました！')}`);
          this.save();
          this.refreshHud();
          this.openStorefrontModal(shopId);
        };
      });
    });
  }

  openHousingModal() {
    const s = this.state;
    const m = this.master;
    const homes = Housing.list(m);
    const cur = Housing.current(s, m);
    const html = `
      <div class="item-card-list">
        ${homes
          .map((h) => {
            const owned = Housing.owned(s, h.id);
            const isCur = cur.id === h.id;
            const price = Housing.price(s, h);
            const err = Housing.reason(s, m, h.id);
            return `
              <div class="item-row" style="flex-direction:column;align-items:stretch">
                <div style="height:128px;border-radius:11px;overflow:hidden;position:relative;margin-bottom:8px">
                  <img src="./${h.evening || h.day}" style="width:100%;height:100%;object-fit:cover" alt="" />
                  <span style="position:absolute;left:8px;bottom:8px;padding:3px 9px;border-radius:99px;background:rgba(15,10,22,0.82);font-size:11px;color:var(--gold)">${h.layout} · 睡眠精神 +${35 + (h.sleep_spirit || 0)}${h.subway ? ' · 地铁直达' : ''}</span>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                  <div class="item-info">
                    <strong>${h.name} ${isCur ? `<span style="color:#9ef0c0;font-size:11px">(${this.t('当前居住', '居住中')})</span>` : ''}</strong>
                    <p>${h.description}</p>
                  </div>
                  <button class="item-act-btn" data-move-home="${h.id}" ${err ? 'disabled' : ''}>
                    ${isCur ? '✓' : owned ? this.t('免费搬入', '引っ越す') : `¥${price.toLocaleString()}`}
                  </button>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
    this.openCustomModal('REAL ESTATE', this.t('宵待不动产 · 置业换房', '宵待ち不動産'), html, (body) => {
      body.querySelectorAll('[data-move-home]').forEach((btn) => {
        btn.onclick = () => {
          const id = btn.getAttribute('data-move-home');
          const [ok, reason] = Housing.move(s, m, id);
          if (!ok) {
            this.toast(reason);
            this.audio.play('ui_denied');
            return;
          }
          this.audio.play('jingle_success', 0.42);
          this.scanAchievements();
          this.save();
          this.refreshHud();
          this.closeModal();
          this.navigate('home');
          this.toast(`${this.t('乔迁新居', '引っ越し完了')}：${m.Homes[id].name}！`);
        };
      });
    });
  }

  // ─── Reception Screen ─────────────────────────────────────────────────────
  renderReception() {
    const s = this.state;
    const m = this.master;
    const shop = m.Shops[this.receptionShop] || m.Shops.milky;
    this.setBackground(shop.reception_background || 'assets/backgrounds/reception.jpg');
    this.audio.playBgm(shop.music || 'assets/audio/lounge.flac');

    document.getElementById('rec_shop_en').textContent = shop.name_en || shop.id.toUpperCase();
    document.getElementById('rec_shop_name').textContent = shop.name;
    document.getElementById('rec_shop_sub').textContent = `${shop.subtitle} · ${this.t('营业时间', '営業時間')} ${this.formatClock(shop.open_minute)}–${this.formatClock(shop.close_minute)}`;

    const castIds = Rules.cast_ids(m, shop.id);
    if (!castIds.includes(this.receptionPicked)) this.receptionPicked = castIds[0];

    const stripEl = document.getElementById('rec_cast_strip');
    stripEl.innerHTML = castIds
      .map((cid) => {
        const c = m.Characters[cid];
        const off = Rules.cast_reason(s, m, cid);
        const sel = cid === this.receptionPicked;
        const hasPort = this.hasAsset(c.portrait);
        const [, , crest] = CAFE_THEMES[shop.id] || CAFE_THEMES.milky;
        return `
          <button class="rec-cast-chip ${sel ? 'selected' : ''} ${off ? 'off' : ''}" data-pick-cast="${cid}">
            <div class="rec-chip-ava">
              ${hasPort ? `<img src="./${c.portrait}" alt="" />` : `<span>${crest}</span>`}
            </div>
            <span class="rec-chip-name">${c.name}</span>
            <span class="rec-chip-state">${off ? this.t('休息/已见', 'お休み') : this.t('当班中', '出勤中')}</span>
          </button>
        `;
      })
      .join('');

    stripEl.querySelectorAll('[data-pick-cast]').forEach((btn) => {
      btn.onclick = () => {
        this.receptionPicked = btn.getAttribute('data-pick-cast');
        this.audio.play('ui_tap', 0.25);
        this.renderReception();
      };
    });

    const cast = m.Characters[this.receptionPicked];
    if (!cast) return;
    const rec = Rules.character(s, cast.id);
    const rel = Rules.relationship(m, rec);
    const offReason = Rules.cast_reason(s, m, cast.id);
    const hasPort = this.hasAsset(cast.portrait);
    const [c1, c2, crest] = CAFE_THEMES[shop.id] || CAFE_THEMES.milky;

    const avaBox = document.getElementById('rec_avatar_box');
    avaBox.style.background = `linear-gradient(135deg,${c1},${c2})`;
    avaBox.innerHTML = hasPort ? `<img src="./${cast.portrait}" alt="" />` : `<span>${crest}</span>`;

    document.getElementById('rec_cast_name').textContent = cast.name;
    document.getElementById('rec_cast_tag').textContent = cast.tagline || '';
    document.getElementById('rec_cast_bond').textContent = `${rel.label} · ${this.t('好感', '好感度')} ${rec.affection}`;
    const shiftEl = document.getElementById('rec_cast_shift');
    shiftEl.textContent = offReason || this.t('● 今日当班可指名', '● 本日、出勤中');
    shiftEl.style.color = offReason ? '#ff9db2' : '#9ef0c0';

    document.getElementById('rec_cast_desc').textContent = Rules.personalize(s, cast.description || '', m, cast.id);
    document.getElementById('rec_entry_lbl').textContent = `${this.t('入场费', '入店料')} (${cast.turns}${this.t('回合', 'ターン')})`;
    document.getElementById('rec_entry_val').textContent = `¥${shop.entry_fee.toLocaleString()}`;
    document.getElementById('rec_nom_lbl').textContent = `${cast.name} ${this.t('指名费', '指名料')}`;
    document.getElementById('rec_nom_val').textContent = `¥${shop.nomination_fee.toLocaleString()}`;

    const nomBtn = document.getElementById('btn_nominate_enter');
    nomBtn.disabled = Boolean(offReason);
    document.getElementById('lbl_nominate_btn').textContent = `${this.t('指名', '指名する')} ${cast.name}`;
    document.getElementById('val_nominate_total').textContent = `¥${(shop.entry_fee + shop.nomination_fee).toLocaleString()}`;

    const anyOpen = castIds.some((cid) => !Rules.cast_reason(s, m, cid));
    const rndBtn = document.getElementById('btn_random_enter');
    rndBtn.disabled = !anyOpen;
    document.getElementById('lbl_random_btn').textContent = this.t('随机进店', 'おまかせ入店');
    document.getElementById('val_random_total').textContent = `¥${shop.entry_fee.toLocaleString()}`;

    nomBtn.onclick = () => this.doEnterCafe(shop.id, cast.id);
    rndBtn.onclick = () => this.doEnterCafe(shop.id, false);
  }

  async doEnterCafe(shopId, nominateCastOrFalse) {
    this.unlockVideoElements();
    const s = this.state;
    const m = this.master;
    if (typeof nominateCastOrFalse === 'string') {
      await this.ensureCastLoaded(nominateCastOrFalse);
    }
    const [ok, idOrErr] = Rules.enter(s, m, shopId, nominateCastOrFalse);
    if (!ok) {
      if (idOrErr === tr_hungry_check(s, m)) Achievements.note(s, m, 'hungry_door');
      this.toast(idOrErr);
      this.audio.play('ui_denied');
      return;
    }
    await this.ensureCastLoaded(idOrErr);
    // Pre-download all dynamic MP4 videos for this heroine on first chat so Wi-Fi/mobile playback never stalls
    await this.preloadCastVideos(idOrErr);
    Achievements.note(s, m, 'enter', { nominated: Boolean(nominateCastOrFalse), shop: shopId });
    Deck.enter_visit(s, m);
    this.scanAchievements();
    this.save();
    this.audio.play('ui_confirm');
    this.enterLoungeScreen(true);
  }

  // ─── Lounge Screen (Core 12-Turn Card Gameplay) ───────────────────────────
  enterLoungeScreen(isFreshEntry = false) {
    const s = this.state;
    const m = this.master;
    const shop = m.Shops[s.visit_shop] || m.Shops.milky;
    this.setBackground(shop.reception_background || 'assets/backgrounds/reception.jpg');
    const curState = Deck.state(s, m);
    if (curState.mute_music) this.audio.stopBgm();
    else this.audio.playBgm(shop.music || 'assets/audio/lounge.flac');

    if (isFreshEntry) {
      this._farewellStarted = false;
      this._postHShowing = false;
      this._deferredUndress = null;
      this._firstLoopHold = null;
      this._introMode = null;
    }

    this.showScreen('lounge');
    // On resume (!isFreshEntry), pass resume=true so any intro_video is skipped straight to loop (game.luau:2218)
    this.applyStateVideo(!isFreshEntry);
    this.renderLounge();

    if (isFreshEntry) {
      // Check Kirara reunion or Rival story beat
      if (StoryRules.reunion_due(s, s.visit_character)) {
        StoryRules.mark(s, 'reunion_kirara');
      }
      const steps = Deck.opening_steps(s, m);
      if (steps && steps.length > 0) {
        this.playDialogueSteps(steps, () => this.renderLounge());
      }
    }
  }

  renderLounge() {
    const s = this.state;
    const m = this.master;
    if (!s.visit_active) return;

    const cast = m.Characters[s.visit_character];
    const record = Rules.character(s, s.visit_character);
    const rel = Rules.relationship(m, record);
    const nextRel = Rules.next_relationship(m, record);
    const stObj = Deck.state(s, m);
    const lv = Deck.level(record, stObj);

    // Restroom background check: pause videos in place instead of unloading src (game.luau:4881)
    const rPhase = Restroom.phase(s);
    if (rPhase && rPhase !== 'returning') {
      this.setRestroomAway(true);
      this.setBackground(
        Restroom.forgotten(s) && rPhase !== 'caught'
          ? 'assets/phone/clara-phone-on-table.jpg'
          : 'assets/phone/clara-empty-seat.jpg'
      );
    } else {
      this.setRestroomAway(false);
      const shop = m.Shops[s.visit_shop] || m.Shops.milky;
      this.setBackground(shop.reception_background || 'assets/backgrounds/reception.jpg');
      // Auto-warm idle picture to aroused_video (or back) unless post_h_video or deferred undress is showing (game.luau:4771)
      if (!this._postHShowing && !this._deferredUndress && !this._introMode) {
        this.applyStateVideo(false);
      }
      if (stObj.mute_music) this.audio.stopBgm();
      else this.audio.playBgm(shop.music || 'assets/audio/lounge.flac');
    }

    const displayName = Rules.knows_name(record) || Trial.CASTS[cast.id] ? cast.name : '？？？';
    document.getElementById('lng_cast_name').textContent = displayName;
    document.getElementById('lng_bond_label').textContent = rel.label;
    document.getElementById('lng_pose_chip').textContent = stObj.name || stObj.label || stObj.id;

    const lvChip = document.getElementById('lng_level_chip');
    lvChip.textContent = Deck.level_label(lv, m);
    lvChip.className = `level-pill l${clamp(lv, 0, 4)}`;

    document.getElementById('lng_turns_now').textContent = Deck.endless(s) ? '∞' : Math.max(0, s.turns);
    document.getElementById('lng_turns_max').textContent = Deck.endless(s) ? '' : `/${Rules.turn_total(s, m)}`;

    // Meters
    const [bVal, bSpan] = Rules.bond_progress(m, record);
    const capTxt = nextRel ? `${record.affection}/${nextRel.threshold}` : `${record.affection}`;
    document.getElementById('lng_love_val').textContent = capTxt;
    document.getElementById('lng_love_fill').style.width = `${clamp((bVal / Math.max(1, bSpan)) * 100, 0, 100)}%`;

    const inMura = (record.excitement || 0) >= 100;
    document.getElementById('lng_doki_lbl').textContent = inMura ? this.t('躁动', 'ムラムラ') : this.t('心动', 'ドキドキ');
    const dokiNum = inMura ? Math.round(record.muramura || 0) : Math.round(record.excitement || 0);
    document.getElementById('lng_doki_val').textContent = dokiNum;
    document.getElementById('lng_doki_fill').style.width = `${clamp(dokiNum, 0, 100)}%`;

    const inH = Deck.h_state(stObj);
    const moodFill = document.getElementById('lng_mood_fill');
    document.getElementById('lng_mood_icon').src = inH ? './assets/ui/ecstasy.svg' : './assets/ui/comfort.svg';
    document.getElementById('lng_mood_lbl').textContent = inH ? this.t('高潮', '絶頂度') : this.t('安心', '安心');
    const moodNum = inH ? Math.round(record.ecstasy || 0) : Math.round(s.comfort || 0);
    document.getElementById('lng_mood_val').textContent = moodNum;
    moodFill.className = `m-fill ${inH ? 'ecstasy' : 'comfort'}`;
    moodFill.style.width = `${clamp(moodNum, 0, 100)}%`;

    document.getElementById('lng_water_val').textContent = Math.round(record.bladder || 0);
    document.getElementById('lng_water_fill').style.width = `${clamp(record.bladder || 0, 0, 100)}%`;

    const ejacChip = document.getElementById('lng_ejac_chip');
    const metersGrid = document.querySelector('.lounge-meters');
    if (inH) {
      ejacChip.classList.remove('hidden');
      metersGrid.classList.add('has-ejac');
      document.getElementById('lng_ejac_val').textContent = Math.round(s.h_ejac || 0);
      document.getElementById('lng_ejac_fill').style.width = `${clamp(s.h_ejac || 0, 0, 100)}%`;
    } else {
      ejacChip.classList.add('hidden');
      metersGrid.classList.remove('has-ejac');
    }

    // Hot Topics
    const hot = Deck.hot_topics(s, m, 3);
    document.getElementById('lng_topic_row').innerHTML = hot
      .map((h) => `<span class="topic-pill">#${h.topic.name || h.topic.label} ${h.heat}</span>`)
      .join('');

    // Status chips
    document.getElementById('chip_guaranteed').classList.toggle('hidden', (s.guaranteed || 0) <= 0);
    document.getElementById('chip_ejac_limit').classList.toggle('hidden', !inH || (s.h_ejac || 0) < 90);

    document.getElementById('lbl_dock_reroll').textContent = `${this.t('重抽', '引直')}(${Deck.rerolls_left(s)})`;

    this.renderHandCards();
    this.refreshHud();
  }

  renderHandCards() {
    const s = this.state;
    const m = this.master;
    const handEl = document.getElementById('lng_hand');
    if (this.dialogueQueue.length > 0) {
      handEl.innerHTML = '';
      return;
    }

    if (s.janken_pending) {
      this.openJankenModal();
      return;
    }

    const cards = Deck.hand_cards(s, m);
    if (!cards || cards.length === 0) {
      if (s.visit_closing || s.turns <= 0) {
        // 1:1 port of game.luau:4779–4815 closing farewell & after_h_video moment before checkout button!
        if (!this._farewellStarted && (s.pending_her_turn_id || '') === '' && !Restroom.phase(s)) {
          if (this._triggerClosingFarewell()) return;
        }
        handEl.innerHTML = `
          <button id="btn_finish_visit" class="primary-cta-btn" style="justify-content:center">
            <div class="cta-text" style="text-align:center">
              <strong>🌙 ${this.t('结束今晚的接待并结算', '今夜の時間を終えて精算する')}</strong>
              <span>${this.t('查看好感提升与余韵加成', '好感度と余韻ボーナスを確認')}</span>
            </div>
          </button>
        `;
        handEl.querySelector('#btn_finish_visit').onclick = () => this.completeVisit();
      } else {
        Deck.deal(s, m);
        this.renderHandCards();
      }
      return;
    }

    const curState = Deck.state(s, m);
    const fallbackSortLabel = (card) => {
      const sid = Deck.sort_id(m, card, curState);
      if (sid === 'chain') return this.t('延续话题', '続き');
      if (card.kind === 'reply') return this.t('回应', '返答');
      if (card.kind === 'stop') return this.t('调整姿态', '体勢戻す');
      if (card.kind === 'ask') return this.t('提问', '質問');
      if (card.kind === 'touch') return this.t('亲密触碰', 'タッチ');
      if (card.kind === 'move') return '♥ H';
      return this.t('交谈', '会話');
    };
    handEl.innerHTML = cards
      .map((card) => {
        const chance = Deck.chance(s, m, card);
        const rawSort = Deck.sort_label(m, card, curState);
        const sortLbl =
          card.kind === 'special'
            ? '★ GOLD'
            : card.kind === 'extend'
              ? this.t('延长', '延長')
              : card.kind === 'event'
                ? this.t('事件', 'イベント')
                : rawSort === 'H'
                  ? '♥ H'
                  : rawSort || fallbackSortLabel(card);
        const pv = Deck.preview_gains(s, m, card);
        const gains = [];
        if (pv.affection > 0) gains.push(`♥+${pv.affection}`);
        if (pv.arousal > 0) gains.push(`💓+${Math.round(pv.arousal)}`);
        if (pv.comfort > 0) gains.push(`🍀+${Math.round(pv.comfort)}`);
        if (pv.ecstasy > 0) gains.push(`💗+${Math.round(pv.ecstasy)}`);
        if (pv.decay < 0.95) gains.push(`${this.t('惯性', '慣れ')}×${pv.decay.toFixed(2)}`);

        const nextSt = card.next_state && m.States[card.next_state] ? m.States[card.next_state] : null;
        const cls = [
          'hand-card-btn',
          card.kind === 'move' ? 'kind-move' : '',
          card.kind === 'special' ? 'kind-special' : '',
          card.climax ? 'kind-finish' : '',
        ]
          .filter(Boolean)
          .join(' ');

        return `
          <button class="${cls}" data-play-card="${card.id}">
            <div class="hc-top">
              <span class="hc-sort">${sortLbl}</span>
              <span class="hc-chance ${chance >= 100 ? 'sure' : ''}">${chance >= 100 ? this.t('必成', '必中') : `${chance}%`}</span>
            </div>
            <div class="hc-title">${Rules.personalize(s, card.label || card.name || card.id, m)}</div>
            <div class="hc-foot">
              ${nextSt ? `<span class="hc-next">→ ${nextSt.name || nextSt.label}</span>` : ''}
              ${
                card.kind === 'extend'
                  ? `<span class="hc-gain">¥${Rules.extension_price(s, m).toLocaleString()} / +4T</span>`
                  : gains.map((g) => `<span class="hc-gain">${g}</span>`).join(' ')
              }
            </div>
          </button>
        `;
      })
      .join('');

    handEl.querySelectorAll('[data-play-card]').forEach((btn) => {
      btn.onclick = () => this.onPlayCard(btn.getAttribute('data-play-card'));
    });
  }

  _triggerClosingFarewell() {
    const s = this.state;
    const m = this.master;
    const castId = s.visit_character;
    const cast = m.Characters[castId];
    const record = Rules.character(s, castId);
    this._farewellStarted = true;
    s.visit_closing = true;

    const afterH = Deck.after_h_moment(s);
    if (afterH) {
      this._postHShowing = true;
      const nudeCs = m.CastStates[`${castId}_nude_idle`] || {};
      let vid = nudeCs.video || '';
      if (afterH !== 'after_h_no_ejaculation' && cast?.after_h_video && this.hasAsset(cast.after_h_video)) {
        vid = cast.after_h_video;
      }
      if (vid && this.hasAsset(vid)) {
        this.sceneVideoNow = vid.replace(/^\.?\/+/, '');
        this.dismissSmile();
        this.playSceneChain({
          loop: vid,
          volume: nudeCs.video_volume ?? 0.85,
          faceBounds: nudeCs.face_bounds || cast?.face_bounds || [0.22, 0, 0.6, 0.44],
        });
      }
      const steps = Rules.moment_steps(s, m, afterH);
      const fallback =
        afterH === 'after_h_inside'
          ? this.t('……居然射在里面了……先让我这样靠一会儿吧♡', '……中に出してくれたんですね。少し、このままでいさせてください♡')
          : this.t('……稍微让我这样休息一下吧。', '……少し、このまま休ませてください。');
      this.save();
      this.playDialogueSteps(steps.length > 0 ? steps : [{ speaker: 'her', text: fallback }], () => this.renderHandCards());
      return true;
    }

    if (Rules.has_flag(record, 'epilogue_due')) {
      this.completeVisit(true);
      return true;
    }

    if (!Rules.flag(s, 'visit:farewell_said')) {
      const ids = s.turns <= 0 ? ['farewell_timeout', 'farewell'] : ['farewell'];
      const steps = Rules.first_moment_steps(s, m, ids);
      const fallback = this.t('今天谢谢你来看我，下次也要再来找我哦♪', '今日はありがとう。また、会いに来てね。');
      this.save();
      this.playDialogueSteps(steps.length > 0 ? steps : [{ speaker: 'her', text: fallback }], () => this.renderHandCards());
      return true;
    }
    return false;
  }

  /**
   * 1:1 port of `card_feedback` (game.luau:1017–1057):
   * Orchestrates masturbate climax takes, card `take` one-shot videos, male finish `[climax -> followup -> loop]` chains,
   * clothed-to-nude `before_undress` deferred `intro_video`, `first_loop` immersive showcase, and `idle` smile/dismiss!
   */
  _applyCardVideoFeedback(res, beforeState) {
    const s = this.state;
    const m = this.master;
    const castId = s.visit_character;

    // 1. Masturbate orgasm take (climax_alt_video on squirt, else climax_video)
    if (res.orgasm && res.orgasm.state === 'masturbate' && !res.state) {
      const beforeCs = m.CastStates[`${castId}_${beforeState.id}`] || {};
      const take =
        res.orgasm.squirt && beforeCs.climax_alt_video && this.hasAsset(beforeCs.climax_alt_video)
          ? beforeCs.climax_alt_video
          : beforeCs.climax_video || '';
      if (take && this.hasAsset(take)) {
        this.sceneVideoNow = '';
        this.applyStateVideo(false, take);
        return { deferredSteps: null };
      }
    }

    // 2. Card's own one-action video (`res.take`)
    if (res.take && this.hasAsset(res.take)) {
      this.playTakeVideo(res.take, beforeState);
      return { deferredSteps: null };
    }

    // 3. State transition (`res.state`)
    if (res.state) {
      const st = res.state;
      let intro = '';
      let followup = '';
      if (res.finish) {
        const wasCs = m.CastStates[`${castId}_${beforeState.id}`] || {};
        intro =
          res.finish.kind === 'face' && wasCs.climax_alt_video && this.hasAsset(wasCs.climax_alt_video)
            ? wasCs.climax_alt_video
            : wasCs.climax_video || '';
        if (intro && intro === wasCs.climax_video) {
          followup = wasCs.climax_followup_video || '';
        }
      } else if (beforeState.kind === 'clothed' && st.kind !== 'clothed') {
        const targetCs = m.CastStates[`${castId}_${st.id}`] || {};
        intro = targetCs.intro_video || '';
        // Deferred undress (game.luau:1040): speak her `before_undress` lines while still dressed, then play undress clip!
        if (intro && this.hasAsset(intro) && res.steps && res.steps.length > 0) {
          let afterIdx = 0;
          for (const step of res.steps) {
            if (step.before_undress) afterIdx += 1;
            else break;
          }
          const splitAt = Math.max(afterIdx, 1);
          const preSteps = res.steps.slice(0, splitAt);
          const postSteps = res.steps.slice(splitAt);
          this._deferredUndress = { intro, postSteps };
          return { deferredSteps: preSteps };
        }
      }
      const videoBefore = this.sceneVideoNow;
      this.applyStateVideo(false, intro, followup);
      // First pass of a new `move` loop: step aside outer UI chrome for immersive first loop (game.luau:2843)
      const firstLoop =
        res.success &&
        res.card &&
        res.card.kind === 'move' &&
        res.state.id !== beforeState.id &&
        !res.climax &&
        this.sceneVideoNow !== videoBefore;
      if (firstLoop && this.sceneSlot) {
        this._firstLoopHold = { slot: this.sceneSlot, lastPos: 0, elapsed: 0 };
        this._syncSceneFocusClass();
      }
      return { deferredSteps: null };
    }

    // 4. Staying in `idle`: play smile/chuckle/blush on success, or immediately `dismissSmile()` on failure!
    if (Deck.state(s, m).id === 'idle') {
      if (res.success) {
        this.playReaction(res.appeal || res.gain || 0, res.lewd === true);
      } else {
        this.dismissSmile();
      }
    } else {
      this.applyStateVideo(false);
    }
    return { deferredSteps: null };
  }

  /**
   * 1:1 port of `replace_feedback` (game.luau:952–970):
   * Triggers reaction smile/blush/chuckle on successful Orders, Gifts, and Chekis while in `idle`!
   */
  _applyActionVideoFeedback(res) {
    const s = this.state;
    const m = this.master;
    const actVideo = res.success && res.action ? res.action.video : '';
    if (actVideo && this.hasAsset(actVideo)) {
      this.dismissSmile();
      const cast = m.Characters[s.visit_character];
      this.playSceneChain({
        loop: actVideo,
        volume: res.action.video_volume ?? 0.7,
        faceBounds: res.action.face_bounds || cast?.face_bounds || [0.22, 0, 0.6, 0.44],
      });
    } else if (Deck.state(s, m).id === 'idle') {
      if (res.success) {
        const appeal = res.appeal || res.gain || 0;
        const lewd = (res.heat_gain || 0) > 0 || (res.muramura_gain || 0) > 0 || res.cheki_h === true;
        this.playReaction(appeal, lewd);
      } else {
        this.dismissSmile();
      }
    }
  }

  onPlayCard(cardId) {
    const s = this.state;
    const m = this.master;
    const beforeState = Deck.state(s, m);
    const res = Deck.play(s, m, cardId);
    if (res.error) {
      this.toast(res.error);
      this.audio.play('ui_denied');
      return;
    }

    // Restroom phone peek / wait cards
    if (res.restroom && Restroom.phase(s) !== '') {
      if (Restroom.phase(s) === 'peeking') {
        Restroom.reveal(s);
        if (Restroom.phase(s) === 'viewing') {
          Achievements.note(s, m, 'camera_roll');
          this.openCameraRollModal();
          return;
        } else {
          // Caught!
          const caughtSteps = Rules.moment_steps(s, m, 'phone_caught');
          Restroom.finish(s);
          Deck.deal(s, m);
          this.audio.play('card_failure_soft');
          this.playDialogueSteps(
            caughtSteps.length > 0 ? caughtSteps : [{ speaker: 'her', text: this.t('……咦？你刚才在看我的手机吗？！', '……えっ、今スマホ見てた！？') }],
            () => this.renderLounge()
          );
          return;
        }
      } else if (Restroom.phase(s) === 'returning') {
        const backSteps = Rules.moment_steps(s, m, 'restroom_back');
        Restroom.finish(s);
        Deck.deal(s, m);
        this.playDialogueSteps(
          backSteps.length > 0 ? backSteps : [{ speaker: 'her', text: this.t('久等啦，我们继续聊吧♪', 'お待たせ♪ 続きをお話しよ！') }],
          () => this.renderLounge()
        );
        return;
      }
    }

    if (res.janken) {
      this.audio.play('gold_card', 0.42);
      this.save();
      this.openJankenModal();
      return;
    }

    if (res.extended) {
      Achievements.note(s, m, 'extend');
      this.audio.play('shop_purchase_el_v1', 0.35);
    } else if (res.climax || res.orgasm) {
      this.audio.play(res.finish ? 'climax_finish' : 'climax_1', 0.45);
    } else if (res.success) {
      this.audio.play(res.lewd ? 'card_ero_success' : 'card_success', 0.36);
    } else {
      this.audio.play('card_failure_soft', 0.32);
    }

    const { deferredSteps } = this._applyCardVideoFeedback(res, beforeState);

    // Show outcome / climax / reveal banner
    if (res.orgasm) {
      this.showLoungeBanner(
        `💗 ${this.t('绝顶高潮', '絶頂')} ×${res.orgasm.count}！`,
        res.orgasm.chain >= 2 ? `${this.t('连续高潮连击', '連続イキ')} ${res.orgasm.chain} CHAIN!` : 'ORGASM!'
      );
    } else if (res.finish) {
      this.showLoungeBanner(`💦 ${res.finish.name}！`, `♥ ${this.t('亲密余韵累积中', '二人の余韻が深まる')}`);
    } else if (res.reveals && res.reveals.length > 0) {
      const pRow = Rules.profile_row(m, s.visit_character, res.reveals[0]);
      if (pRow) this.showLoungeBanner(`✦ ${this.t('解锁档案', 'プロフィール解放')}`, `${pRow.label} → ${pRow.value}`);
    } else if (res.flags && res.flags.includes('contact_exchanged')) {
      this.showLoungeBanner('📱 LIME 交换成功！', this.t('回家后就能收到她的消息啦', '自宅に戻るとメッセージが届きます'));
    } else if (res.outcome === 'great') {
      this.showLoungeBanner('✦ GREAT!!', `+${res.gain} ♥ ${res.book_bonus?.join(' ') || ''}`);
    } else if (!res.success) {
      const hint = Deck.refusal_hint(s, m, res);
      this.showLoungeBanner(res.outcome === 'partial' ? '△ PARTIAL' : '✕ MISS', hint || '');
    } else if (res.gain > 0 || res.heat_gain > 0) {
      const parts = [];
      if (res.gain > 0) parts.push(`${this.t('好感', '好感')} +${res.gain}`);
      if (res.heat_gain > 0) parts.push(`${this.t('心动', 'ドキドキ')} +${Math.round(res.heat_gain)}`);
      if (res.muramura_gain > 0) parts.push(`${this.t('躁动', 'ムラムラ')} +${Math.round(res.muramura_gain)}`);
      if (res.comfort_gain > 0) parts.push(`${this.t('安心', '安心')} +${Math.round(res.comfort_gain)}`);
      this.showLoungeBanner('♥ HIT!', parts.join(' · '));
    }

    this.scanAchievements();
    this.save();
    this.renderLounge();

    const afterSpeech = () => {
      // Lift first-loop immersive hold as soon as her last bubble closes (whichever ends first, game.luau:930)
      if (this._firstLoopHold) {
        this._firstLoopHold = null;
        this._syncSceneFocusClass();
      }
      if (res.creampie) {
        this.completeVisit(true);
        return;
      }
      if (res.restroom) {
        this.triggerRestroomEvent();
        return;
      }
      this.renderLounge();
    };

    if (deferredSteps && this._deferredUndress) {
      const def = this._deferredUndress;
      this.playDialogueSteps(deferredSteps, () => {
        this._deferredUndress = null;
        this.applyStateVideo(false, def.intro, '', () => {
          if (def.postSteps && def.postSteps.length > 0) {
            this.playDialogueSteps(def.postSteps, afterSpeech);
          } else {
            afterSpeech();
          }
        });
      });
    } else if (res.steps && res.steps.length > 0) {
      this.playDialogueSteps(res.steps, afterSpeech);
    } else {
      afterSpeech();
    }
  }

  showLoungeBanner(title, sub = '') {
    const box = document.getElementById('lng_banner_overlay');
    box.innerHTML = `<strong>${title}</strong>${sub ? `<span>${sub}</span>` : ''}`;
    box.classList.remove('hidden');
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => box.classList.add('hidden'), 2300);
  }

  playDialogueSteps(steps, onDone) {
    this.dialogueQueue = [...steps];
    this.onDialogueDone = onDone;
    document.getElementById('lng_hand').innerHTML = '';
    this._advanceDialogue();
  }

  _advanceDialogue() {
    const bubbleEl = document.getElementById('lng_bubble');
    if (this.dialogueQueue.length === 0) {
      bubbleEl.classList.add('hidden');
      const cb = this.onDialogueDone;
      this.onDialogueDone = null;
      if (cb) cb();
      return;
    }
    const step = this.dialogueQueue.shift();
    const s = this.state;
    const m = this.master;
    const cast = m.Characters[s.visit_character];
    const record = Rules.character(s, s.visit_character);
    const herName = Rules.knows_name(record) || Trial.CASTS[cast?.id] ? cast?.name : '？？？';

    const spk =
      step.speaker === 'stage'
        ? '✦'
        : step.speaker === 'you'
          ? s.player_name || this.t('你', 'あなた')
          : herName;

    document.getElementById('lng_bubble_speaker').textContent = spk;
    document.getElementById('lng_bubble_text').textContent = Rules.personalize(s, step.text || '', m, s.visit_character);
    document.getElementById('lng_bubble_hint').textContent =
      this.dialogueQueue.length > 0 ? this.t('点击继续 ▾', 'タップで続く ▾') : this.t('点击选牌 ▾', 'タップで閉じる ▾');
    bubbleEl.classList.remove('hidden');
  }

  triggerRestroomEvent() {
    const s = this.state;
    const m = this.master;
    if (!Restroom.begin(s, m, Math.random())) {
      this.renderLounge();
      return;
    }
    Achievements.note(s, m, 'restroom');
    const leaveSteps = Rules.moment_steps(s, m, 'restroom');
    this.playDialogueSteps(
      leaveSteps.length > 0 ? leaveSteps : [{ speaker: 'her', text: this.t('不好意思，我去一下洗手间哦♪', 'ごめんね、ちょっとお手洗い行ってくる♪') }],
      () => {
        Restroom.depart(s);
        this.save();
        this.renderLounge();
      }
    );
  }

  openCameraRollModal() {
    const s = this.state;
    const m = this.master;
    const cast = m.Characters[s.visit_character];
    const ps = Restroom.scene(s, m);
    const hasRoll = ps && this.hasAsset(ps.camera_roll);
    const html = `
      <div style="text-align:center">
        <p style="font-size:12px;color:#e0c6cf;margin-bottom:10px">${this.t(`趁${cast.name}不在，偷偷翻看她的手机相册……`, `${cast.name}が戻る前に、こっそり写真フォルダを覗く……`)}</p>
        <div style="max-height:54dvh;overflow-y:auto;border-radius:18px;border:2px solid rgba(255,215,228,0.35);background:#0c0a10;padding:6px">
          ${
            hasRoll
              ? `<img src="./${ps.camera_roll}" style="width:100%;display:block;border-radius:12px" alt="" />`
              : `<div style="padding:36px 16px;color:#e5cbd4">${this.t(`发现了许多 ${cast.name} 私底下的自拍与日常备忘照片♡`, `${cast.name}の普段の自撮りや秘密のメモがたくさん並んでいる♡`)}</div>`
          }
        </div>
        <button id="btn_put_phone_back" class="primary-cta-btn" style="justify-content:center;margin-top:12px">
          <div class="cta-text" style="text-align:center"><strong>📱 ${this.t('悄悄把手机放回原位', 'そっとスマホを戻す')}</strong></div>
        </button>
      </div>
    `;
    this.openCustomModal('SECRET CAMERA ROLL', `${cast.name} ${this.t('的手机相册', 'のスマホ')}`, html, (body) => {
      body.querySelector('#btn_put_phone_back').onclick = () => {
        this.closeModal();
        Restroom.wait(s);
        const backSteps = Rules.moment_steps(s, m, 'restroom_back');
        Restroom.finish(s);
        Deck.deal(s, m);
        this.save();
        this.playDialogueSteps(
          backSteps.length > 0 ? backSteps : [{ speaker: 'her', text: this.t('久等啦～刚才没发生什么吧？♪', 'お待たせ〜♪ 待っててくれてありがとう！') }],
          () => this.renderLounge()
        );
      };
    });
  }

  openJankenModal() {
    const s = this.state;
    const m = this.master;
    const cast = m.Characters[s.visit_character];
    const html = `
      <div style="text-align:center;padding:8px 0">
        <p style="font-size:13px;color:#ffe6ba;margin-bottom:14px">${this.t(`与 ${cast.name} 猜拳！获胜后下一张牌成功率 100%！`, `${cast.name}とじゃんけん！勝てば次の一枚が必ず成功！`)}</p>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">
          <button class="rose-cta-btn" data-jk="rock"><span style="font-size:28px">✊</span><strong>${this.t('石头', 'グー')}</strong></button>
          <button class="rose-cta-btn" data-jk="scissors"><span style="font-size:28px">✌</span><strong>${this.t('剪刀', 'チョキ')}</strong></button>
          <button class="rose-cta-btn" data-jk="paper"><span style="font-size:28px">✋</span><strong>${this.t('布', 'パー')}</strong></button>
        </div>
      </div>
    `;
    this.openCustomModal('★ GOLD CARD JANKEN', this.t('心跳猜拳', 'じゃんけん勝負'), html, (body) => {
      body.querySelectorAll('[data-jk]').forEach((btn) => {
        btn.onclick = () => {
          const hand = btn.getAttribute('data-jk');
          const res = Deck.janken(s, m, hand);
          if (res.draw) {
            this.toast(this.t('平局！再来一次！', 'あいこ！もう一回！'));
            this.audio.play('ui_tap');
            return;
          }
          this.closeModal();
          this.audio.play(res.win ? 'jingle_success' : 'card_failure_soft', 0.4);
          this.showLoungeBanner(res.win ? '🎉 JANKEN WIN!!' : '💦 JANKEN LOSE', res.win ? this.t('下一张牌 100% 必成！', '次の一枚 100% 成功！') : '');
          this.scanAchievements();
          this.save();
          if (res.steps && res.steps.length > 0) this.playDialogueSteps(res.steps, () => this.renderLounge());
          else this.renderLounge();
        };
      });
    });
  }

  openLoungeActionSheet(category) {
    const s = this.state;
    const m = this.master;
    const rows =
      category === 'order'
        ? Rules.shop_menu(m, s.visit_shop)
        : Object.values(m.Actions).filter((a) => a.category === 'gift' && Rules.action_applies(s, m, a));

    // Also include LOVE BLASTER arcade booth option in order menu so mobile players can always enjoy co-op arcade!
    const hasArcadeOnMenu = rows.some((r) => r.id === 'arcade');
    const extraArcade = category === 'order' && !hasArcadeOnMenu && m.Actions.arcade ? [m.Actions.arcade] : [];

    const allRows = [...rows, ...extraArcade];
    const html = `
      <div class="item-card-list">
        ${allRows
          .map((act) => {
            const isExtraArcade = extraArcade.includes(act);
            const reason = isExtraArcade
              ? s.money < act.cost
                ? this.t('钱包余额不足', 'お金が足りません')
                : s.turns <= 0
                  ? this.t('回合已结束', '時間終了')
                  : null
              : Rules.action_reason(s, m, act);
            const item = act.item_id ? m.Items[act.item_id] : null;
            const imgPath = act.image || (item && item.image) || '';
            const hasImg = this.hasAsset(imgPath);
            const qty = item ? Rules.quantity(s, item.id) : null;
            const chance = Rules.chance(s, m, act);
            const pref = category === 'gift' && item ? Rules.gift_preference(m, s.visit_character, item.id) : '';
            const prefBadge = pref === 'love' ? '💖 最爱×3' : pref === 'like' ? '💕 喜欢×2' : '';

            return `
              <div class="item-row" style="${reason ? 'opacity:0.55' : ''}">
                ${hasImg ? `<img class="item-thumb" src="./${imgPath}" alt="" />` : `<div class="item-thumb" style="display:flex;align-items:center;justify-content:center;font-size:22px">${act.id === 'arcade' ? '🕹️' : category === 'order' ? '🍹' : '🎁'}</div>`}
                <div class="item-info">
                  <strong>${act.name || act.label} ${qty != null ? `<span style="font-size:11px;color:#9ef0c0">(持有 ${qty})</span>` : ''} ${prefBadge ? `<span style="font-size:10px;color:#ff9ec4">${prefBadge}</span>` : ''}</strong>
                  <p>${reason || act.description || `${this.t('成功率', '成功率')} ${chance}%`}</p>
                  <span class="item-effect-tag">♥+${act.affection_gain || 0} · 💓+${act.excitement_gain || 0}</span>
                </div>
                <button class="item-act-btn" data-do-action="${act.id}" data-extra-arcade="${isExtraArcade ? '1' : ''}" ${reason ? 'disabled' : ''}>
                  ${act.cost > 0 ? `¥${act.cost.toLocaleString()}` : this.t('赠送', '渡す')}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
    `;

    this.openCustomModal(
      category === 'order' ? 'CAFE MENU' : 'GIFT BOX',
      category === 'order' ? this.t('店内点单菜单', '注文メニュー') : this.t('赠送随身礼物', '贈りものを渡す'),
      html,
      (body) => {
        body.querySelectorAll('[data-do-action]').forEach((btn) => {
          btn.onclick = () => {
            const aid = btn.getAttribute('data-do-action');
            if (aid === 'arcade') {
              this.closeModal();
              this.launchArcadeInVisit();
              return;
            }
            this.closeModal();
            this.executeLoungeAction(aid);
          };
        });
      }
    );
  }

  executeLoungeAction(actionId) {
    const s = this.state;
    const m = this.master;
    const res = Rules.act(s, m, actionId, Math.random(), Math.random());
    if (res.error) {
      this.toast(res.error);
      this.audio.play('ui_denied');
      return;
    }

    if (res.action.category === 'order' && actionId !== 'cheki') {
      Achievements.note(s, m, 'order', { action_id: actionId });
    } else if (res.action.category === 'gift') {
      Achievements.note(s, m, 'gift', {
        success: res.success,
        item_id: res.action.item_id,
        preference: Rules.gift_preference(m, s.visit_character, res.action.item_id),
        aphrodisiac: Rules.is_aphrodisiac(m, res.action),
      });
    }

    this.audio.play(res.success ? 'card_success' : 'card_failure_soft', 0.38);
    this._applyActionVideoFeedback(res);
    this.scanAchievements();
    this.save();

    if (res.ring) {
      const prop = Deck.propose(s, m);
      StoryRules.won(s);
      this.save();
      this.showLoungeBanner('💍 求婚成功！！', this.t('她答应成为与你共度一生的人♡', 'プロポーズ成功♡'));
      this.playDialogueSteps(prop.steps, () => this.renderLounge());
      return;
    }

    if (res.cheki) {
      s.pending_cheki_id = '';
      this.save();
      const showPolaroid = () => this.openChekiRevealModal(res.cheki, res.new_photo, res.gain);
      if (res.steps && res.steps.length > 0) this.playDialogueSteps(res.steps, showPolaroid);
      else showPolaroid();
      return;
    }

    if (res.gain > 0) this.showLoungeBanner(`♥ +${res.gain}`, res.action.name || '');
    if (res.steps && res.steps.length > 0) {
      this.playDialogueSteps(res.steps, () => {
        if (res.restroom) this.triggerRestroomEvent();
        else this.renderLounge();
      });
    } else {
      if (res.restroom) this.triggerRestroomEvent();
      else this.renderLounge();
    }
  }

  openChekiRevealModal(photo, isNew, gain) {
    const cast = this.master.Characters[photo.character_id];
    const hasImg = this.hasAsset(photo.image);
    const [c1, c2, crest] = CAFE_THEMES[cast?.shop_id] || CAFE_THEMES.milky;
    const html = `
      <div style="text-align:center">
        <div style="background:#fffaf5;color:#2b1e26;padding:12px 12px 18px;border-radius:14px;max-width:250px;margin:0 auto 12px;box-shadow:0 12px 32px rgba(0,0,0,0.5)">
          <div style="aspect-ratio:2/3;border-radius:8px;overflow:hidden;background:linear-gradient(145deg,${c1},${c2});display:flex;align-items:center;justify-content:center;color:#fff;font-size:48px">
            ${hasImg ? `<img src="./${photo.image}" style="width:100%;height:100%;object-fit:cover" alt="" />` : `<span>${crest} 📸</span>`}
          </div>
          <strong style="display:block;margin-top:10px;font-size:14px">${photo.title || photo.caption || cast?.name}</strong>
          <span style="font-size:11px;color:#8a6d78">${photo.rarity.toUpperCase()} ${isNew ? '· ★ NEW!' : ''} · ♥+${gain}</span>
        </div>
        <button id="btn_keep_cheki" class="primary-cta-btn" style="justify-content:center">
          <div class="cta-text" style="text-align:center"><strong>📸 ${this.t('收入相册珍藏', 'アルバムにしまう')}</strong></div>
        </button>
      </div>
    `;
    this.audio.play('reward_unlock', 0.4);
    this.openCustomModal('CHEKI POLAROID', this.t('拍立得纪念写真', 'チェキ撮影'), html, (body) => {
      body.querySelector('#btn_keep_cheki').onclick = () => {
        this.closeModal();
        this.renderLounge();
      };
    });
  }

  completeVisit(goEpilogue = false) {
    const s = this.state;
    const m = this.master;
    if (!s.visit_active) return;

    const castId = s.visit_character;
    const cast = m.Characters[castId];
    const record = Rules.character(s, castId);
    const hRes = Rules.h_result(s, m);
    const arRes = Rules.arousal_result(s, m);
    const totalGain = record.affection - (s.visit_start_affection || 0);
    const spent = s.visit_spent || 0;

    Achievements.note(s, m, 'visit_end', {
      spent,
      epilogue: goEpilogue,
      gain: totalGain,
      first: record.visits === 1,
      order: Rules.relationship(m, record).order,
      affection: record.affection,
      cast: castId,
    });

    Rules.leave(s, m);
    Line.tick(s, m);
    Rules.deliver_messages(s, m);
    this.scanAchievements();
    this.save();
    this.audio.play('jingle_affection', 0.42);

    if (goEpilogue || Rules.has_flag(record, 'epilogue_due')) {
      record.flags = (record.flags || []).filter((f) => f !== 'epilogue_due');
      Rules.grant_flag(record, 'epilogue_seen');
      this.scanAchievements();
      this.save();
      this.playWeddingEpilogue(castId);
      return;
    }

    const html = `
      <div style="text-align:center;padding:6px 0">
        <h3 style="font-size:21px;margin-bottom:4px">${cast.name} · ${this.t('今晚接待总结', '今夜のレポート')}</h3>
        <p style="font-size:12px;color:#dec8d0;margin-bottom:12px">${Rules.next_goal(m, record)}</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px">
          <div style="padding:10px;border-radius:12px;background:rgba(255,255,255,0.06)">
            <span style="font-size:11px;color:#cbb5bc;display:block">${this.t('本次好感提升', '獲得好感度')}</span>
            <strong style="font-size:22px;color:#ff94b8">+${totalGain}</strong>
          </div>
          <div style="padding:10px;border-radius:12px;background:rgba(255,255,255,0.06)">
            <span style="font-size:11px;color:#cbb5bc;display:block">${this.t('今晚消费总额', '本日のお会計')}</span>
            <strong style="font-size:22px;color:var(--gold)">¥${spent.toLocaleString()}</strong>
          </div>
        </div>
        ${arRes ? `<p style="font-size:12px;color:#ffd3e2;margin-bottom:6px">💓 ${this.t('心动/躁动余韵折算好感', '余韻ボーナス')}: +${arRes.gain}</p>` : ''}
        ${hRes ? `<p style="font-size:12px;color:#ffb8dc;margin-bottom:6px">💗 ${this.t(`亲密高潮 ${hRes.orgasms} 次 (最大连击 ${hRes.chain})`, `絶頂 ${hRes.orgasms}回 (最大連続 ${hRes.chain})`)}: +${hRes.gain}</p>` : ''}
        <button id="btn_visit_done" class="primary-cta-btn" style="justify-content:center;margin-top:10px">
          <div class="cta-text" style="text-align:center"><strong>🏠 ${this.t('带着余韵返回家中', '余韻を胸に自宅へ帰る')}</strong></div>
        </button>
      </div>
    `;
    this.openCustomModal('VISIT SUMMARY', this.t('离店结账单', 'お会計・結果'), html, (body) => {
      body.querySelector('#btn_visit_done').onclick = () => {
        this.closeModal();
        this.navigate('home');
      };
    });
  }

  playWeddingEpilogue(castId) {
    const cast = this.master.Characters[castId];
    const lines = Object.values(this.master.EpilogueLines || {})
      .filter((r) => r.character_id === castId)
      .sort((a, b) => (a.step || 0) - (b.step || 0));

    this.audio.playBgm('assets/audio/story/yakusoku.flac', 0.22);
    const textLines =
      lines.length > 0
        ? lines.map((l) => Rules.personalize(this.state, l.text, this.master, castId)).join('\n\n')
        : this.t(
            `与 ${cast.name} 许下了一生的誓言，恶魔的100天赌约由你们的真爱彻底赢下！\n从此以后，每一个清晨与夜晚都有她温柔相伴♡`,
            `${cast.name}と永遠を誓い合い、悪魔との100日間の賭けに勝利した！\nこれからもずっと、ふたりの幸せな日々が続いていく♡`
          );

    const html = `
      <div style="text-align:center;padding:8px 4px">
        <span class="eyebrow" style="color:var(--gold)">💍 HAPPY WEDDING EPILOGUE</span>
        <h3 style="font-size:24px;margin:6px 0 10px">${cast.name} & ${this.state.player_name || this.t('你', 'あなた')}</h3>
        <div style="max-height:45dvh;overflow-y:auto;padding:12px;border-radius:14px;background:rgba(255,255,255,0.06);text-align:left;font-size:14px;line-height:1.7;white-space:pre-wrap">${textLines}</div>
        <button id="btn_epilogue_ok" class="primary-cta-btn" style="justify-content:center;margin-top:14px">
          <div class="cta-text" style="text-align:center"><strong>✨ ${this.t('回到幸福日常（继续自由游玩）', '幸せな日常へ戻る')}</strong></div>
        </button>
      </div>
    `;
    this.openCustomModal('TRUE ENDING', this.t('终章 · 共度一生的人', 'エピローグ'), html, (body) => {
      body.querySelector('#btn_epilogue_ok').onclick = () => {
        this.closeModal();
        this.navigate('home');
      };
    });
  }

  // ─── Arcade Minigame (LOVE BLASTER) ───────────────────────────────────────
  launchArcadeInVisit() {
    const s = this.state;
    const m = this.master;
    const act = m.Actions.arcade || { cost: 1500 };
    if (s.visit_active) {
      if (s.money < act.cost) {
        this.toast(this.t('钱包余额不足', 'お金が足りません'));
        return;
      }
      s.money -= act.cost;
      s.visit_spent += act.cost;
      Achievements.note(s, m, 'arcade');
    }

    this.hideCharacterStage();
    this.setBackground('assets/backgrounds/shops/neo.jpg');
    this.showScreen('arcade');

    const cast = m.Characters[s.visit_character || 'hina'] || m.Characters.hina || { name: 'Hina' };
    document.getElementById('arcade_speaker').textContent = cast.name;
    const canvas = document.getElementById('arcade_canvas');
    if (this.arcadeGame) this.arcadeGame.stop();

    this.arcadeGame = new ArcadeGame({
      canvas,
      lang: this.lang,
      partnerName: cast.name,
      callYou: Rules.call_name(s, m, cast.id),
      audio: this.audio,
      onComment: (txt) => {
        document.getElementById('arcade_comment').textContent = txt;
      },
      onFinish: (sum) => this.finishArcadeSession(sum),
    });

    const beamBtn = document.getElementById('btn_arcade_beam');
    const giveBtn = document.getElementById('btn_arcade_give');
    const contBtn = document.getElementById('btn_arcade_continue');
    const autoBtn = document.getElementById('btn_arcade_auto');

    clearInterval(this._arcadeUiTimer);
    this._arcadeUiTimer = setInterval(() => {
      if (!this.arcadeGame || this.screen !== 'arcade') return;
      const S = this.arcadeGame.S;
      beamBtn.disabled = !S.love_ready;
      beamBtn.textContent = S.love_ready
        ? `💗 ${this.t('释放 LOVE TWIN BEAM!!', 'LOVE TWIN BEAM 発射!!')}`
        : `💗 LOVE BEAM (${Math.floor(S.love)}%)`;
      giveBtn.classList.toggle('hidden', !S.ask);
      contBtn.classList.toggle('hidden', S.state !== 'gameover' || S.credits <= 0);
    }, 150);

    beamBtn.onclick = () => this.arcadeGame.triggerLoveBeam();
    giveBtn.onclick = () => this.arcadeGame.triggerGiveLife();
    contBtn.onclick = () => this.arcadeGame.triggerContinue();
    autoBtn.onclick = () => {
      this.arcadeGame.autoMode = !this.arcadeGame.autoMode;
      autoBtn.textContent = `🤖 ${this.t('自动', 'AUTO')}: ${this.arcadeGame.autoMode ? this.t('开', 'ON') : this.t('关', 'OFF')}`;
    };
    document.getElementById('btn_arcade_secret').onclick = () => {
      if (this.arcadeGame.triggerSecret()) this.toast('★ FULL POWER LV10 + BARRIER!');
    };
    document.getElementById('btn_arcade_exit').onclick = () => {
      this.finishArcadeSession(this.arcadeGame.summary());
    };

    // Touchpad drag control
    const pad = document.getElementById('arcade_touchpad');
    let dragOrigin = null;
    let shipOrigin = null;
    pad.onpointerdown = (e) => {
      pad.setPointerCapture(e.pointerId);
      const p1 = this.arcadeGame.S.players[0];
      dragOrigin = { x: e.clientX, y: e.clientY };
      shipOrigin = { x: p1.x, y: p1.y };
      this.arcadeGame.touchTarget = { x: p1.x, y: p1.y };
    };
    pad.onpointermove = (e) => {
      if (!dragOrigin || !shipOrigin || !this.arcadeGame) return;
      const r = pad.getBoundingClientRect();
      const dx = ((e.clientX - dragOrigin.x) / Math.max(1, r.width)) * 420;
      const dy = ((e.clientY - dragOrigin.y) / Math.max(1, r.height)) * 240;
      this.arcadeGame.touchTarget = {
        x: clamp(shipOrigin.x + dx, 14, 460),
        y: clamp(shipOrigin.y + dy, 10, 206),
      };
    };
    const endPad = () => {
      dragOrigin = null;
      if (this.arcadeGame) this.arcadeGame.touchTarget = null;
    };
    pad.onpointerup = endPad;
    pad.onpointercancel = endPad;

    this.arcadeGame.start();
  }

  finishArcadeSession(summary) {
    clearInterval(this._arcadeUiTimer);
    if (this.arcadeGame) {
      this.arcadeGame.stop();
      this.arcadeGame = null;
    }
    const s = this.state;
    const m = this.master;
    let gainInfo = { gain: 0, new_hi: false };
    if (s.visit_active) {
      gainInfo = ArcadeRules.finish(s, m, summary);
    } else {
      const rec = ArcadeRules.record(s);
      rec.hi = Math.max(rec.hi, summary.score1, summary.score2);
      rec.plays += 1;
      if (summary.all_clear) rec.clears += 1;
    }
    this.scanAchievements();
    this.save();
    this.audio.play('result_complete', 0.4);

    if (s.visit_active) {
      this.enterLoungeScreen(false);
      this.showLoungeBanner(`🕹️ LOVE BLASTER 💗×${summary.hearts}`, `${this.t('好感提升', '好感度')} +${gainInfo.gain}`);
    } else {
      this.navigate('home');
    }
  }

  // ─── Sleep & Day Transition ───────────────────────────────────────────────
  handleSleep() {
    const s = this.state;
    const m = this.master;
    const err = Rules.prepare_sleep(s, m);
    if (err) {
      this.toast(err);
      return;
    }
    Achievements.note(s, m, 'sleep', { minute: s.minute });

    const reports = [...(s.relation_reports || [])];
    s.relation_reports = [];
    Rules.finish_sleep(s, m);
    Line.tick(s, m);
    Rules.deliver_messages(s, m);
    this.scanAchievements();
    this.save();
    this.audio.play('jingle_morning', 0.4);

    if (Trial.over(s)) {
      this.openTrialEndModal();
      return;
    }

    if (StoryRules.deadline_passed(s)) {
      StoryRules.rewind(s);
      this.save();
      this.story.playScenes(['bad_end'], () => {
        this.navigate('home');
        this.toast(this.t('恶魔将日历拨回了剩余50天（钱包与好感全部保留）！', '時計の針が残り50日に巻き戻された！'));
      });
      return;
    }

    const reminderId = StoryRules.reminder(s);
    const afterReports = () => {
      if (reminderId) {
        StoryRules.mark(s, reminderId);
        this.save();
        this.story.playScenes([reminderId], () => this.navigate('home'));
      } else {
        this.navigate('home');
      }
    };

    if (reports.length > 0) {
      const html = `
        <div class="item-card-list">
          ${reports
            .map((rep) => {
              const c = m.Characters[rep.character_id];
              const fromL = m.Relationships[rep.from_id]?.label || rep.from_id;
              const toL = m.Relationships[rep.to_id]?.label || rep.to_id;
              return `
                <div class="item-row" style="flex-direction:column;align-items:flex-start">
                  <strong>${c ? c.name : rep.character_id}: ${fromL} → <span style="color:#ff9ec4">${toL}</span></strong>
                  <p>${rep.blocked ? `🔒 ${rep.hint}` : `✨ ${this.t('关系正式迈入新阶段！', 'ふたりの関係が進展しました！')} ${rep.hint || ''}`}</p>
                </div>
              `;
            })
            .join('')}
        </div>
        <button id="btn_rep_ok" class="primary-cta-btn" style="justify-content:center;margin-top:12px">
          <div class="cta-text" style="text-align:center"><strong>☀ ${this.t('迎接新的一天', '新しい朝を迎える')}</strong></div>
        </button>
      `;
      this.openCustomModal('MORNING REPORT', this.t('昨夜的羁绊变化', '関係の変化'), html, (body) => {
        body.querySelector('#btn_rep_ok').onclick = () => {
          this.closeModal();
          afterReports();
        };
      });
    } else {
      afterReports();
    }
  }

  openTrialEndModal() {
    const html = `
      <div style="text-align:center;padding:12px 4px">
        <h3 style="font-size:21px;margin-bottom:8px">${this.t('3天体验版日程已结束！', '3日間の体験版が終了しました！')}</h3>
        <p style="font-size:13px;color:#e0c8d0;margin-bottom:14px">${this.t('你可以在下方一键切换为「100天全量解锁模式」，保留当前存档继续畅玩全部24名角色与3大街区！', '「全開放モード」に切り替えて、そのまま100日間・全24キャストを続けて遊べます！')}</p>
        <button id="btn_unlock_full" class="primary-cta-btn" style="justify-content:center">
          <div class="cta-text" style="text-align:center"><strong>🔓 ${this.t('切换为全量解锁版继续游玩', '全開放モードで続ける')}</strong></div>
        </button>
      </div>
    `;
    this.openCustomModal('TRIAL COMPLETE', this.t('体验版结束', '体験版終了'), html, (body) => {
      body.querySelector('#btn_unlock_full').onclick = () => {
        Trial.set(false);
        this.savePrefs();
        this.closeModal();
        this.navigate('home');
      };
    });
  }

  // ─── Modals: Bag, LIME, Album, Profile, Achievements, Name, Settings ──────
  openBagModal() {
    const s = this.state;
    const m = this.master;
    const inLounge = Boolean(s.visit_active) || this.screen === 'lounge';
    const place = inLounge ? 'lounge' : this.screen === 'city' ? 'city' : 'home';
    const owned = (s.bag || []).filter((b) => b.quantity > 0 && m.Items[b.item_id]);

    const hDesc = Condition.describe(s, m, 'hunger');
    const sDesc = Condition.describe(s, m, 'spirit');
    const buffNamesZh = {
      conversation: '会话成功率+8%',
      perfume: '清香+6%',
      alluring_perfume: '魅惑心动×1.4',
      focus: '擦洗力+10%',
      sleep: '安眠精神+20',
      endurance: '持久射精减半',
      tobacco_smell: '烟味−5%',
    };
    const buffNamesJa = {
      conversation: '会話+8%',
      perfume: '香り+6%',
      alluring_perfume: '魅惑×1.4',
      focus: '集中+10%',
      sleep: '安眠+20',
      endurance: '持久×0.5',
      tobacco_smell: '煙草臭−5%',
    };
    const bMap = this.lang === 'ja' ? buffNamesJa : buffNamesZh;
    const activeBuffs = (s.buffs || []).filter((b) => bMap[b.id] && Life.buff(s, b.id));

    const statusHeaderHtml = `
      <div class="bag-status-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <span class="eyebrow" style="color:var(--gold)">${this.t('当前自身状态', '現在のコンディション')}</span>
          <span style="font-size:11px;color:#dec8d0">${inLounge ? this.t('店内进食/补给不消耗回合', '店内の飲食・ケアはターン消費なし') : `${this.t('钱包', '所持金')}: ¥${(s.money || 0).toLocaleString()}`}</span>
        </div>
        <div class="bag-status-grid">
          <div class="bag-stat-box">
            <div class="bag-stat-head">
              <span>🍚 ${this.t('饱腹度', 'お腹')}</span>
              <strong style="color:#ffd48a">${Math.round(s.hunger)} / 100</strong>
            </div>
            <div class="cond-track" style="height:5px"><div class="cond-fill hunger" style="width:${clamp(s.hunger, 0, 100)}%"></div></div>
            <span class="bag-stat-hint">${hDesc.label}${hDesc.hint ? ` · ${hDesc.hint}` : ''}</span>
          </div>
          <div class="bag-stat-box">
            <div class="bag-stat-head">
              <span>✨ ${this.t('精神力', '精神')}</span>
              <strong style="color:#b8c8ff">${Math.round(s.spirit)} / 100</strong>
            </div>
            <div class="cond-track" style="height:5px"><div class="cond-fill spirit" style="width:${clamp(s.spirit, 0, 100)}%"></div></div>
            <span class="bag-stat-hint">${sDesc.label}${sDesc.hint ? ` · ${sDesc.hint}` : ''}</span>
          </div>
        </div>
        ${
          activeBuffs.length > 0
            ? `<div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:8px">
                ${activeBuffs.map((b) => `<span class="buff-tag">✦ ${bMap[b.id]}</span>`).join('')}
              </div>`
            : ''
        }
      </div>
    `;

    const listHtml =
      owned.length === 0
        ? `<p style="text-align:center;color:#cbb5bc;padding:24px">${this.t('背包里暂无食物或道具，去街上的便利店或药妆店买些补给吧！', '持ちものがありません。街のお店で買ってこよう！')}</p>`
        : `
      <div class="item-card-list">
        ${owned
          .map((b) => {
            const it = m.Items[b.item_id];
            const isGift = it.kind === 'gift';
            const useErr = isGift ? (inLounge ? null : Life.use_reason(s, it, place, m)) : it.kind === 'tool' ? null : Life.use_reason(s, it, place, m);
            const hasImg = this.hasAsset(it.image);
            return `
              <div class="item-row">
                ${hasImg ? `<img class="item-thumb" src="./${it.image}" alt="" />` : `<div class="item-thumb" style="display:flex;align-items:center;justify-content:center;font-size:20px">🍱</div>`}
                <div class="item-info">
                  <strong>${it.name} <span style="color:#9ef0c0;font-size:11px">×${b.quantity}</span></strong>
                  <p>${it.description || ''}</p>
                  <span class="item-effect-tag">${Life.effect(it, m)}</span>
                </div>
                <button class="item-act-btn" data-use-bag="${it.id}" ${useErr ? 'disabled' : ''}>
                  ${isGift ? (inLounge ? this.t('送给她', '渡す') : this.t('店内送出', 'お店で渡す')) : this.t('食用/使用', '使う')}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
    const html = statusHeaderHtml + listHtml;

    this.openCustomModal('INVENTORY & STATUS', this.t('随身背包 · 状态与补给', '持ちもの・コンディション'), html, (body) => {
      body.querySelectorAll('[data-use-bag]').forEach((btn) => {
        btn.onclick = () => {
          const id = btn.getAttribute('data-use-bag');
          const item = m.Items[id];
          if (item && item.kind === 'gift' && inLounge) {
            const giftAct = Object.values(m.Actions || {}).find((a) => a.category === 'gift' && a.item_id === id);
            if (giftAct) {
              this.closeModal();
              this.executeLoungeAction(giftAct.id);
              return;
            }
          }
          const res = Life.use(s, m, id, place);
          if (res.error) {
            this.toast(res.error);
            this.audio.play('ui_denied');
            return;
          }
          if (id === 'cigarettes') Achievements.note(s, m, 'smoke');
          else Achievements.note(s, m, 'eat', { item_id: id });
          this.audio.play(res.item.kind === 'food' ? 'life_bite' : 'life_drink', 0.45);
          this.toast(`${res.item.name}: ${Life.effect(res.item, m)}`);
          this.scanAchievements();
          this.save();
          this.refreshHud();
          if (this.screen === 'home') this.renderHome();
          else if (this.screen === 'lounge') this.renderLounge();
          this.openBagModal();
        };
      });
    });
  }

  async openMessagesModal(activeCastId = '') {
    const s = this.state;
    const m = this.master;
    clearInterval(this.linePaceTimer);
    if (this.lineRoomCast) Line.pace(this.lineRoomCast, false);

    if (!activeCastId) {
      this.lineRoomCast = '';
      const contacts = Line.contacts(s, m);
      const html =
        contacts.length === 0
          ? `<p style="text-align:center;color:#cbb5bc;padding:28px">${this.t('还没有交换联系方式的店员。\n在店内聊天推进关系并打出「交换LIME」手牌吧！', 'まだ連絡先を交換したキャストがいません。\nお店で仲良くなって連絡先を交換しよう！')}</p>`
          : contacts
              .map((c) => {
                const hasPort = this.hasAsset(c.cast.portrait);
                const preview = c.typing
                  ? this.t('对方正在输入…', '入力中…')
                  : c.last
                    ? c.last.retracted
                      ? this.t('消息已撤回', '送信を取り消しました')
                      : Rules.personalize(s, c.last.text || '📷 [照片]', m, c.id)
                    : this.t('已添加好友', '友だち追加済み');
                return `
                  <button class="lime-contact-row" data-lime-cast="${c.id}">
                    <div class="rec-chip-ava" style="margin:0;flex-shrink:0">
                      ${hasPort ? `<img src="./${c.cast.portrait}" alt="" />` : `<span>💬</span>`}
                    </div>
                    <div style="flex:1;min-width:0">
                      <div style="display:flex;justify-content:space-between">
                        <strong>${c.cast.name}</strong>
                        <span style="font-size:10px;color:#bba5ac">${c.last ? `Day ${c.last.day} ${this.formatClock(c.last.minute)}` : ''}</span>
                      </div>
                      <p style="font-size:12px;color:#d6c0c8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${preview}</p>
                    </div>
                    ${c.unread > 0 ? `<span class="nav-badge" style="position:static">${c.unread}</span>` : ''}
                  </button>
                `;
              })
              .join('');

      this.openCustomModal('LIME MESSENGER', 'LIME', html, (body) => {
        body.querySelectorAll('[data-lime-cast]').forEach((btn) => {
          btn.onclick = () => this.openMessagesModal(btn.getAttribute('data-lime-cast'));
        });
      });
      return;
    }

    await this.ensureCastLoaded(activeCastId);
    this.lineRoomCast = activeCastId;
    Line.pace(activeCastId, true);
    Rules.deliver_next(s, m, activeCastId);
    Line.read(s, m, activeCastId);
    for (const msg of s.messages || []) {
      if (msg.character_id === activeCastId && msg.unsend && !msg.retracted) {
        Achievements.note(s, m, 'unsend_seen');
      }
    }
    this.scanAchievements();
    this.save();
    this.refreshHud();

    const cast = m.Characters[activeCastId];
    const msgs = (s.messages || []).filter((x) => x.character_id === activeCastId).slice(-40);
    const choices = Line.choices(s, m, activeCastId);
    const btns = Line.buttons(m);
    const typing = Line.typing(s, activeCastId);

    const html = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <button id="btn_lime_back" class="mini-pill-btn">← ${this.t('联系人列表', '一覧へ')}</button>
        <span style="font-size:12px;color:var(--gold)">${Rules.relationship(m, Rules.character(s, activeCastId)).label}</span>
      </div>
      <div id="lime_stream" class="lime-chat-stream">
        ${msgs
          .map((msg) => {
            const hasPhoto = msg.image && !msg.retracted && this.hasAsset(msg.image);
            return `
              <div class="lime-msg ${msg.direction} ${msg.retracted ? 'retracted' : ''}">
                ${msg.retracted ? this.t('对方撤回了一条消息', 'メッセージの送信を取り消しました') : Rules.personalize(s, msg.text || '', m, activeCastId)}
                ${hasPhoto ? `<img class="lime-photo-img" src="./${msg.image}" alt="" onclick="window.open('./${msg.image}','_blank')" />` : msg.photo_id && !msg.retracted ? `<div style="margin-top:6px;padding:12px;border-radius:10px;background:rgba(255,160,200,0.18);font-size:12px">📸 ${cast.name} 的私密自拍照♡</div>` : ''}
                <span class="lime-stamp">Day ${msg.day} · ${this.formatClock(msg.minute)}</span>
              </div>
            `;
          })
          .join('')}
        ${typing ? `<div class="lime-msg incoming" style="opacity:0.75">${cast.name} ${this.t('正在输入…', '入力中…')}</div>` : ''}
      </div>

      ${
        choices.length > 0
          ? `<div class="lime-choices">
              ${choices
                .map(
                  (c) => `<button class="lime-choice-btn" data-lime-opt="${c.option}">💬 ${Rules.personalize(s, c.text, m, activeCastId)}</button>`
                )
                .join('')}
            </div>`
          : `<div class="lime-quick-btns">
              ${btns
                .map((b) => {
                  const why = Line.button_reason(s, m, activeCastId, b.kind);
                  return `<button class="lime-quick-btn" data-lime-quick="${b.kind}" ${why ? 'disabled' : ''} title="${why || ''}">${b.label}${why ? ` (${why})` : ''}</button>`;
                })
                .join('')}
            </div>`
      }
    `;

    this.openCustomModal('LIME CHAT', cast.name, html, (body) => {
      const stream = body.querySelector('#lime_stream');
      if (stream) stream.scrollTop = stream.scrollHeight;
      body.querySelector('#btn_lime_back').onclick = () => this.openMessagesModal('');
      body.querySelectorAll('[data-lime-opt]').forEach((btn) => {
        btn.onclick = () => {
          Line.choose(s, m, activeCastId, Number(btn.getAttribute('data-lime-opt')));
          this.audio.play('ui_tap');
          this.save();
          this.openMessagesModal(activeCastId);
        };
      });
      body.querySelectorAll('[data-lime-quick]').forEach((btn) => {
        btn.onclick = () => {
          Line.press(s, m, activeCastId, btn.getAttribute('data-lime-quick'));
          this.audio.play('ui_tap');
          this.save();
          this.openMessagesModal(activeCastId);
        };
      });
    });

    if (typing) {
      this.linePaceTimer = setTimeout(() => {
        if (this.lineRoomCast === activeCastId) this.openMessagesModal(activeCastId);
      }, 950);
    }
  }

  collectAlbumVideos(castId) {
    const m = this.master;
    const cast = m.Characters?.[castId];
    if (!cast) return [];
    const rows = [];
    const seenPaths = new Set();
    const pushVideo = (id, title, relPath, loop = true) => {
      if (!relPath) return;
      const clean = relPath.replace(/^\.?\/+/, '');
      if (!clean.endsWith('.mp4') || !this.hasAsset(clean) || seenPaths.has(clean)) return;
      seenPaths.add(clean);
      rows.push({ id, title, path: clean, loop });
    };

    const csIdle = m.CastStates?.[`${castId}_idle`];
    if (csIdle?.aroused_video) pushVideo('idle_aroused', this.t('心动待机 (脸红喘息)', 'ドキドキ待機'), csIdle.aroused_video, true);

    for (const [key, cs] of Object.entries(m.CastStates || {})) {
      if (cs.character_id !== castId || cs.state_id === 'idle') continue;
      const st = m.States?.[cs.state_id];
      const stName = st?.name || st?.label || cs.state_id;
      if (cs.intro_video) pushVideo(`${key}_intro`, `${stName} · ${this.t('导入', '導入')}`, cs.intro_video, false);
      if (cs.video) pushVideo(key, stName, cs.video, true);
      if (cs.climax_video) pushVideo(`${key}_climax`, `${stName} · ${this.t('绝顶', '絶頂')}`, cs.climax_video, false);
      if (cs.climax_alt_video) pushVideo(`${key}_climax_alt`, `${stName} · ${this.t('特殊绝顶', '別絶頂')}`, cs.climax_alt_video, false);
    }
    if (cast.after_h_video) pushVideo('after_h', this.t('事后温存余韵', '事後の余韻'), cast.after_h_video, true);
    if (cast.epilogue_video) pushVideo('epilogue', this.t('幸福终章影像', '最後の動画'), cast.epilogue_video, true);
    return rows;
  }

  openAlbumVideoReplay(castId, row) {
    const overlay = document.getElementById('album_video_overlay');
    const v = document.getElementById('album_replay_video');
    const titleEl = document.getElementById('album_replay_title');
    if (!overlay || !v || !row) return;
    const cast = this.master.Characters[castId];
    titleEl.textContent = `${cast ? cast.name : ''} · ${row.title}`;
    overlay.classList.remove('hidden');
    v.loop = row.loop !== false;
    v.style.opacity = '1';
    this._attachAndPlayVideo(v, row.path, cast?.face_bounds || [0.22, 0, 0.6, 0.44], this.audio.enabled, 0.85);
  }

  closeAlbumVideoReplay() {
    const overlay = document.getElementById('album_video_overlay');
    const v = document.getElementById('album_replay_video');
    if (overlay) overlay.classList.add('hidden');
    if (v) {
      v._keepPlaying = false;
      v.pause();
      if (v.getAttribute('src')) {
        v.removeAttribute('src');
        v.removeAttribute('data-clean-key');
        v.load();
      }
    }
  }

  async openAlbumModal(tab = 'cheki', videoCastId = '') {
    const s = this.state;
    const m = this.master;
    const chekis = s.photos || [];
    const lPhotos = s.line_photos || [];
    const pickedCast = videoCastId || (s.visit_active ? s.visit_character : Rules.focus_cast(s, m)) || 'clara';
    if (tab === 'video') await this.ensureCastLoaded(pickedCast);

    let extraCastFilter = '';
    let gridHtml = '';
    if (tab === 'cheki') {
      gridHtml =
        chekis.length === 0
          ? `<p style="grid-column:1/-1;text-align:center;color:#cbb5bc;padding:28px">${this.t('还没有拍立得收藏，在店内点单「拍立得」留下纪念吧！', 'まだチェキがありません。お店でチェキを注文しよう！')}</p>`
          : chekis
              .map((p) => {
                const row = (m.Chekis || {})[p.cheki_id];
                const img = row && this.hasAsset(row.image) ? `./${row.image}` : '';
                return `
                  <div class="photo-tile" ${img ? `onclick="window.open('${img}','_blank')"` : ''}>
                    ${img ? `<img src="${img}" alt="" />` : `<span style="font-size:28px">📸</span>`}
                    <span class="photo-tile-cap">${row ? row.title || row.rarity : p.cheki_id}</span>
                  </div>
                `;
              })
              .join('');
    } else if (tab === 'line') {
      gridHtml =
        lPhotos.length === 0
          ? `<p style="grid-column:1/-1;text-align:center;color:#cbb5bc;padding:28px">${this.t('还没有收到 LIME 照片，在 LIME 聊天或求自拍收集吧！', 'まだLIME写真がありません。チャットで集めよう！')}</p>`
          : lPhotos
              .map((p) => {
                const row = (m.LinePhotos || {})[p.photo_id];
                const img = row && this.hasAsset(row.image) ? `./${row.image}` : '';
                return `
                  <div class="photo-tile" ${img ? `onclick="window.open('${img}','_blank')"` : ''}>
                    ${img ? `<img src="${img}" alt="" />` : `<span style="font-size:28px">💌</span>`}
                    <span class="photo-tile-cap">${m.Characters[p.character_id]?.name || ''}</span>
                  </div>
                `;
              })
              .join('');
    } else {
      // Video Replay Album (1:1 port of album_videos.luau)
      const videoCasts = Rules.cast_ids(m).filter((cid) => this.hasAsset(m.Characters[cid]?.idle_video));
      const activeCid = videoCasts.includes(pickedCast) ? pickedCast : videoCasts[0] || 'clara';
      await this.ensureCastLoaded(activeCid);
      const record = Rules.character(s, activeCid);
      const vRows = this.collectAlbumVideos(activeCid);
      const unlockedCount = vRows.filter((r) => Rules.has_flag(record, 'album_video:' + r.path)).length;

      extraCastFilter = `
        <div class="filter-pills" style="margin-top:-2px">
          ${videoCasts
            .map(
              (cid) =>
                `<button class="filter-pill ${cid === activeCid ? 'active' : ''}" data-alb-vcast="${cid}">${m.Characters[cid].name}</button>`
            )
            .join('')}
        </div>
        <p style="font-size:11.5px;color:var(--gold);margin-bottom:8px">🎬 ${m.Characters[activeCid]?.name} ${this.t('已解锁动态影像', '解放済み動画')}: ${unlockedCount} / ${vRows.length}</p>
      `;

      gridHtml =
        vRows.length === 0
          ? `<p style="grid-column:1/-1;text-align:center;color:#cbb5bc;padding:24px">${this.t('暂无可回放视频资源', '再生可能な動画がありません')}</p>`
          : vRows
              .map((r, idx) => {
                const unlocked = Rules.has_flag(record, 'album_video:' + r.path);
                const cast = m.Characters[activeCid];
                const hasPort = cast && this.hasAsset(cast.portrait);
                return `
                  <button class="photo-tile" data-play-alb-vid="${idx}" style="${unlocked ? 'border-color:rgba(255,190,214,0.55)' : 'opacity:0.48'}">
                    ${
                      unlocked && hasPort
                        ? `<img src="./${cast.portrait}" style="filter:brightness(0.78)" alt="" />`
                        : ''
                    }
                    <span style="position:absolute;font-size:26px">${unlocked ? '▶' : '🔒'}</span>
                    <span class="photo-tile-cap">${unlocked ? r.title : '？？？'}</span>
                  </button>
                `;
              })
              .join('');

      const html = `
        <div class="filter-pills">
          <button class="filter-pill" data-alb-tab="cheki">📸 ${this.t('拍立得', 'チェキ')} (${chekis.length})</button>
          <button class="filter-pill" data-alb-tab="line">💌 LIME (${lPhotos.length})</button>
          <button class="filter-pill active" data-alb-tab="video">🎬 ${this.t('动态回放', '動画')}</button>
        </div>
        ${extraCastFilter}
        <div class="photo-grid">${gridHtml}</div>
      `;
      this.openCustomModal('MEMORY ALBUM', this.t('回忆相册', 'アルバム'), html, (body) => {
        body.querySelectorAll('[data-alb-tab]').forEach((btn) => {
          btn.onclick = () => this.openAlbumModal(btn.getAttribute('data-alb-tab'), activeCid);
        });
        body.querySelectorAll('[data-alb-vcast]').forEach((btn) => {
          btn.onclick = () => this.openAlbumModal('video', btn.getAttribute('data-alb-vcast'));
        });
        body.querySelectorAll('[data-play-alb-vid]').forEach((btn) => {
          btn.onclick = () => {
            const row = vRows[Number(btn.getAttribute('data-play-alb-vid'))];
            if (!row) return;
            if (!Rules.has_flag(record, 'album_video:' + row.path)) {
              this.toast(this.t('在店内达成对应互动后即可解锁回放！', 'お店で体験すると解放されます！'));
              this.audio.play('ui_denied');
              return;
            }
            this.openAlbumVideoReplay(activeCid, row);
          };
        });
      });
      return;
    }

    const html = `
      <div class="filter-pills">
        <button class="filter-pill ${tab === 'cheki' ? 'active' : ''}" data-alb-tab="cheki">📸 ${this.t('拍立得', 'チェキ')} (${chekis.length})</button>
        <button class="filter-pill ${tab === 'line' ? 'active' : ''}" data-alb-tab="line">💌 LIME (${lPhotos.length})</button>
        <button class="filter-pill ${tab === 'video' ? 'active' : ''}" data-alb-tab="video">🎬 ${this.t('动态回放', '動画')}</button>
      </div>
      <div class="photo-grid">${gridHtml}</div>
    `;
    this.openCustomModal('MEMORY ALBUM', this.t('回忆相册', 'アルバム'), html, (body) => {
      body.querySelectorAll('[data-alb-tab]').forEach((btn) => {
        btn.onclick = () => this.openAlbumModal(btn.getAttribute('data-alb-tab'), pickedCast);
      });
    });
  }

  async openProfileModal(castId = '') {
    const s = this.state;
    const m = this.master;
    const targetId = castId || (s.visit_active ? s.visit_character : Rules.focus_cast(s, m));
    await this.ensureCastLoaded(targetId);

    const cast = m.Characters[targetId];
    const record = Rules.character(s, targetId);
    const [known, total] = Rules.profile_count(m, record);
    const allCasts = Rules.cast_ids(m);
    const profiles = Object.values(m.Profiles || {})
      .filter((p) => p.character_id === targetId)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
    const milestones = Rules.milestones(m, record);

    const html = `
      <div class="filter-pills">
        ${allCasts
          .map(
            (cid) =>
              `<button class="filter-pill ${cid === targetId ? 'active' : ''}" data-prof-cast="${cid}">${m.Characters[cid].name}</button>`
          )
          .join('')}
      </div>
      <div style="padding:10px;border-radius:12px;background:rgba(255,255,255,0.06);margin-bottom:10px">
        <strong>${cast.name} · ${Rules.relationship(m, record).label} (♥ ${record.affection})</strong>
        <p style="font-size:11px;color:var(--gold);margin-top:3px">${Rules.next_goal(m, record)} · ${this.t('档案解锁', '判明')} ${known}/${total}</p>
      </div>
      <h3 style="font-size:14px;margin:8px 0 6px;color:var(--rose)">✦ ${this.t('两人的里程碑', 'ふたりの記録')}</h3>
      <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:12px">
        ${milestones
          .map(
            (ms) =>
              `<span class="tag-chip" style="${ms.done ? 'background:rgba(242,168,182,0.28);color:#fff' : 'opacity:0.4'}">${ms.done ? '✓' : '🔒'} ${ms.row.label || ms.row.name}</span>`
          )
          .join('')}
      </div>
      <h3 style="font-size:14px;margin:8px 0 6px;color:var(--rose)">✦ ${this.t('24问个人秘密档案', 'プロフィール帳')}</h3>
      <div class="item-card-list">
        ${profiles
          .map((p) => {
            const ok = Rules.profile_known(record, p);
            return `
              <div class="item-row" style="padding:8px 11px;${ok ? '' : 'opacity:0.55'}">
                <div class="item-info">
                  <span style="font-size:10px;color:#cbb5bc">${p.group || ''} · ${p.label}</span>
                  <strong>${ok ? p.value : '？？？'}</strong>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
    this.openCustomModal('CAST PROFILE', `${cast.name} ${this.t('的个人档案', 'のプロフィール')}`, html, (body) => {
      body.querySelectorAll('[data-prof-cast]').forEach((btn) => {
        btn.onclick = () => this.openProfileModal(btn.getAttribute('data-prof-cast'));
      });
    });
  }

  openAchievementsModal(groupId = 'all') {
    const s = this.state;
    const m = this.master;
    Achievements.see_all(s);
    this.save();
    this.refreshHud();

    const groups = Achievements.groups(m, s);
    const rows =
      groupId === 'all'
        ? Achievements.rows(m).filter((r) => !r.secret || Achievements.got(s, r.id))
        : (groups.find((g) => g.id === groupId)?.rows || []);

    const html = `
      <p style="font-size:12px;color:var(--gold);margin-bottom:8px">🏆 ${this.t('已达成成就', '達成実績')}: ${Achievements.count(s, m)} / ${Achievements.total(m)}</p>
      <div class="filter-pills">
        <button class="filter-pill ${groupId === 'all' ? 'active' : ''}" data-ach-grp="all">${this.t('全部', 'すべて')}</button>
        ${groups.map((g) => `<button class="filter-pill ${groupId === g.id ? 'active' : ''}" data-ach-grp="${g.id}">${g.label}</button>`).join('')}
      </div>
      <div class="item-card-list">
        ${rows
          .map((r) => {
            const got = Achievements.got(s, r.id);
            const hasIcon = this.hasAsset(r.icon);
            return `
              <div class="item-row" style="${got ? 'border-color:rgba(232,203,159,0.5)' : 'opacity:0.5'}">
                ${hasIcon ? `<img class="item-thumb" src="./${r.icon}" alt="" />` : `<div class="item-thumb" style="display:flex;align-items:center;justify-content:center;font-size:20px">${got ? '🏆' : '🔒'}</div>`}
                <div class="item-info">
                  <strong>${r.secret && !got ? '？？？' : r.name}</strong>
                  <p>${r.condition || ''}</p>
                </div>
                <span style="font-size:11px;color:${got ? 'var(--gold)' : '#998b92'}">${got ? '★ GET' : ''}</span>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
    this.openCustomModal('ACHIEVEMENTS', this.t('成就殿堂', '実績一覧'), html, (body) => {
      body.querySelectorAll('[data-ach-grp]').forEach((btn) => {
        btn.onclick = () => this.openAchievementsModal(btn.getAttribute('data-ach-grp'));
      });
    });
  }

  openNameModal(isFirstBoot = false) {
    const cur = this.state.player_name || '';
    const html = `
      <div style="padding:6px 0">
        <p style="font-size:13px;color:#e0c8d0;margin-bottom:10px">${this.t('请输入店员们对你的称呼（最多12字）：', 'キャストから呼んでほしい名前を入力してください（12文字まで）：')}</p>
        <input id="inp_player_name" type="text" maxlength="12" value="${cur || this.t('主人', 'ご主人')}" style="width:100%;padding:12px 14px;border-radius:12px;border:1px solid rgba(242,168,182,0.55);background:rgba(12,8,18,0.8);color:#fff;font-size:16px;margin-bottom:12px" />
        <button id="btn_save_name" class="primary-cta-btn" style="justify-content:center">
          <div class="cta-text" style="text-align:center"><strong>✓ ${this.t('确认名字并开始', 'この名前ではじめる')}</strong></div>
        </button>
        ${
          isFirstBoot && !Trial.on && !this.state.story?.prologue
            ? `<button id="btn_play_prologue" class="quiet-cta-btn" style="width:100%;margin-top:8px">
                <span>🎬 ${this.t('同时观看「100天恶魔赌约」序章剧情', 'プロローグ（悪魔との100日の賭け）を見る')}</span>
              </button>`
            : ''
        }
      </div>
    `;
    this.openCustomModal('PLAYER NAME', this.t('你的名字', 'あなたの名前'), html, (body) => {
      const inp = body.querySelector('#inp_player_name');
      const confirmName = (withPrologue) => {
        const err = Rules.set_name(this.state, inp.value, this.master);
        if (err) {
          this.toast(err);
          return;
        }
        this.save();
        this.closeModal();
        this.renderHome();
        this.refreshHud();
        if (withPrologue) {
          this.story.playScenes(['prologue_intro', 'prologue_cafe', 'prologue_azazel'], (aff) => {
            StoryRules.finish_prologue(this.state, this.master, aff || 5);
            this.scanAchievements();
            this.save();
            this.navigate('home');
          });
        }
      };
      body.querySelector('#btn_save_name').onclick = () => confirmName(false);
      const proBtn = body.querySelector('#btn_play_prologue');
      if (proBtn) proBtn.onclick = () => confirmName(true);
    });
  }

  openSettingsModal() {
    const s = this.state;
    const html = `
      <div class="item-card-list">
        <div class="item-row">
          <div class="item-info"><strong>🌐 ${this.t('界面与剧本语言', '表示言語')}</strong><p>${this.lang === 'zh' ? '当前：简体中文' : '現在：日本語'}</p></div>
          <button id="set_lang" class="item-act-btn">${this.lang === 'zh' ? '切換日本語' : '切换中文'}</button>
        </div>
        <div class="item-row">
          <div class="item-info"><strong>🔊 ${this.t('背景音乐与音效', 'サウンド')}</strong><p>${this.audio.enabled ? 'ON' : 'OFF'}</p></div>
          <button id="set_sound" class="item-act-btn">${this.audio.enabled ? this.t('关闭静音', 'ミュート') : this.t('开启声音', 'ONにする')}</button>
        </div>
        <div class="item-row">
          <div class="item-info"><strong>🔓 ${this.t('游戏内容范围', 'ゲームモード')}</strong><p>${Trial.on ? this.t('体验版规则 (3天/1店/3人)', '体験版ルール (3日間/3人)') : this.t('全量解锁版 (100天/20店/24人)', '全開放モード (100日間/24人)')}</p></div>
          <button id="set_trial" class="item-act-btn">${Trial.on ? this.t('切至全量版', '全開放へ') : this.t('切至体验版', '体験版へ')}</button>
        </div>
        <div class="item-row">
          <div class="item-info"><strong>🎬 ${this.t('恶魔赌约序章剧情', 'プロローグ再生')}</strong><p>${this.t('随时重温开场邂逅与恶魔契约演出', 'オープニング物語を再生')}</p></div>
          <button id="set_prologue" class="item-act-btn">${this.t('播放序章', '再生')}</button>
        </div>
        <div class="item-row">
          <div class="item-info"><strong>🕹️ LOVE BLASTER</strong><p>${this.t('直接试玩双人合作弹幕街机', 'シューティングをすぐ遊ぶ')}</p></div>
          <button id="set_arcade" class="item-act-btn">${this.t('启动街机', '起動')}</button>
        </div>
        <div class="item-row">
          <div class="item-info"><strong>📐 ${this.t('视频锚点与缩放编辑器', '動画アンカー・ズーム編集')}</strong><p>${this.t('可视化调整不同手机屏比下各视频的锚点与缩放', '画面比率ごとの動画位置・倍率を調整')}</p></div>
          <button id="set_editor" class="item-act-btn">${this.t('打开编辑器', '開く')}</button>
        </div>
        <div class="item-row">
          <div class="item-info"><strong>💎 ${this.t('测试辅助：资金+¥500,000 & 解锁全街区', 'デバッグ支援：資金+50万＆全街解放')}</strong><p>${this.t('方便快速体验全部9家店、买房与送礼', '全店舗・引っ越し・買い物をすぐ試せます')}</p></div>
          <button id="set_boost" class="item-act-btn">+¥500k</button>
        </div>
        <div class="item-row">
          <div class="item-info"><strong>🗑 ${this.t('重置当前存档', 'セーブデータ初期化')}</strong><p>${this.t('清空进度并从第一天重新开始', '最初からやり直す')}</p></div>
          <button id="set_wipe" class="item-act-btn" style="background:#8f2d46">${this.t('重置存档', '削除')}</button>
        </div>
      </div>
    `;
    this.openCustomModal('SETTINGS', this.t('系统设置与辅助', '設定'), html, (body) => {
      body.querySelector('#set_lang').onclick = async () => {
        this.closeModal();
        await this.toggleLanguage();
      };
      body.querySelector('#set_sound').onclick = () => {
        this.audio.setEnabled(!this.audio.enabled);
        this.savePrefs();
        this.openSettingsModal();
      };
      body.querySelector('#set_trial').onclick = () => {
        Trial.set(!Trial.on);
        this.savePrefs();
        this.refreshHud();
        if (this.screen === 'home') this.renderHome();
        else if (this.screen === 'city') this.renderCity();
        this.openSettingsModal();
      };
      body.querySelector('#set_prologue').onclick = () => {
        this.closeModal();
        this.story.playScenes(['prologue_intro', 'prologue_cafe', 'prologue_azazel'], (aff) => {
          StoryRules.finish_prologue(s, this.master, aff || 5);
          this.save();
          this.navigate('home');
        });
      };
      body.querySelector('#set_arcade').onclick = () => {
        this.closeModal();
        this.launchArcadeInVisit();
      };
      const edBtn = body.querySelector('#set_editor');
      if (edBtn) {
        edBtn.onclick = () => {
          window.open('./editor.html', '_blank');
        };
      }
      body.querySelector('#set_boost').onclick = () => {
        s.money += 500000;
        s.district_unlocked = 3;
        s.hunger = 100;
        s.spirit = 100;
        this.scanAchievements();
        this.save();
        this.refreshHud();
        if (this.screen === 'city') this.renderCity();
        this.audio.play('shop_purchase_el_v1');
        this.toast(this.t('已注入 ¥500,000、补满状态并解锁全部 3 大街区！', '¥500,000追加＆全街エリア解放しました！'));
      };
      body.querySelector('#set_wipe').onclick = () => {
        if (confirm(this.t('确定要清空存档从头开始吗？', '本当にセーブデータを削除しますか？'))) {
          this.resetSave();
          this.closeModal();
          this.navigate('home');
          this.openNameModal(true);
        }
      };
    });
  }

  // ─── Achievements Popup & Modal Helpers ───────────────────────────────────
  scanAchievements() {
    if (!this.master) return;
    Achievements.scan(this.state, this.master);
    const id = Achievements.pop_notice(this.state);
    if (id && this.master.Achievements[id]) {
      const row = this.master.Achievements[id];
      const pop = document.getElementById('ach_popup');
      const hasIcon = this.hasAsset(row.icon);
      pop.innerHTML = `
        ${hasIcon ? `<img src="./${row.icon}" alt="" />` : `<span style="font-size:26px">🏆</span>`}
        <div style="flex:1">
          <span class="eyebrow" style="color:var(--gold)">ACHIEVEMENT UNLOCKED!</span>
          <strong style="font-size:14px">${row.name}</strong>
          <p style="font-size:11px;color:#dec8d0">${row.condition || ''}</p>
        </div>
      `;
      pop.classList.remove('hidden');
      this.audio.play('ach_unlock_2', 0.35);
      clearTimeout(this._achTimer);
      this._achTimer = setTimeout(() => pop.classList.add('hidden'), 2400);
    }
  }

  openCustomModal(eyebrow, title, bodyHtml, afterMount = null) {
    document.getElementById('modal_eyebrow').textContent = eyebrow;
    document.getElementById('modal_title').textContent = title;
    const body = document.getElementById('modal_body');
    body.innerHTML = bodyHtml;
    document.getElementById('modal_backdrop').classList.remove('hidden');
    if (afterMount) afterMount(body);
  }

  closeModal() {
    clearTimeout(this.linePaceTimer);
    if (this.lineRoomCast) {
      Line.pace(this.lineRoomCast, false);
      this.lineRoomCast = '';
    }
    document.getElementById('modal_backdrop').classList.add('hidden');
  }

  toast(msg) {
    if (!msg) return;
    const box = document.getElementById('toast_box');
    box.textContent = msg;
    box.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => box.classList.add('hidden'), 2400);
  }

  _bindGlobalEvents() {
    document.body.addEventListener('pointerdown', () => {
      this.audio.unlock();
      this.unlockVideoElements();
    });
    window.addEventListener('resize', () => this.reflowActiveVideos());

    document.getElementById('btn_lang_toggle').onclick = () => this.toggleLanguage();
    document.getElementById('btn_settings').onclick = () => this.openSettingsModal();
    document.getElementById('btn_open_bag').onclick = () => this.openBagModal();
    document.getElementById('btn_cond_hunger').onclick = () => {
      const d = Condition.describe(this.state, this.master, 'hunger');
      this.toast(`${d.label} (${d.value}/100) · ${d.hint}`);
    };
    document.getElementById('btn_cond_spirit').onclick = () => {
      const d = Condition.describe(this.state, this.master, 'spirit');
      this.toast(`${d.label} (${d.value}/100) · ${d.hint}`);
    };

    // Home actions
    document.getElementById('btn_go_city').onclick = () => {
      this.audio.play('ui_confirm');
      this.state.district_id = Life.home_district(this.state, this.master);
      this.navigate('city');
    };
    document.getElementById('btn_home_bag').onclick = () => this.openBagModal();
    document.getElementById('btn_home_work').onclick = () => this.navigate('work');
    document.getElementById('btn_home_rest').onclick = () => {
      const err = Rules.pass_time(this.state, this.master);
      if (err) {
        this.toast(err);
        return;
      }
      Line.tick(this.state, this.master);
      Rules.deliver_messages(this.state, this.master);
      this.audio.play('life_light', 0.35);
      this.save();
      this.renderHome();
      this.refreshHud();
      this.toast(this.t('小憩片刻，精神 +12！', 'ひと息ついて、精神 +12！'));
    };
    document.getElementById('btn_home_sleep').onclick = () => this.handleSleep();
    document.getElementById('btn_edit_name').onclick = () => this.openNameModal(false);
    document.getElementById('home_tv_banner').onclick = () => {
      const res = TV.claim(this.state, this.master);
      if (!res) return;
      this.audio.play('jingle_promotion', 0.42);
      this.save();
      this.renderHome();
      this.refreshHud();
      this.toast(
        this.t(
          `📺 观看完毕！获得奖金 ¥${res.money.toLocaleString()} + 特上和牛便当！`,
          `📺 CM視聴プレゼント！¥${res.money.toLocaleString()} + 特上和牛弁当を獲得！`
        )
      );
    };

    // Bottom Nav tabs
    document.querySelectorAll('[data-open-modal]').forEach((btn) => {
      btn.onclick = () => {
        const kind = btn.getAttribute('data-open-modal');
        this.audio.play('ui_tap');
        if (kind === 'messages') this.openMessagesModal('');
        else if (kind === 'album') this.openAlbumModal('cheki');
        else if (kind === 'profile') this.openProfileModal('');
        else if (kind === 'achievements') this.openAchievementsModal('all');
      };
    });

    // City & Reception back buttons
    document.getElementById('btn_city_back').onclick = () => {
      this.audio.play('ui_tap');
      this.navigate('home');
    };
    document.getElementById('btn_city_bag').onclick = () => this.openBagModal();
    document.getElementById('btn_rec_back').onclick = () => {
      this.audio.play('ui_tap');
      this.navigate('city');
    };

    // Lounge interactions
    document.getElementById('lng_bubble').onclick = () => {
      this.audio.play('ui_tap', 0.2);
      this._advanceDialogue();
    };
    document.getElementById('btn_toggle_ui').onclick = () => {
      this.uiHidden = !this.uiHidden;
      document.getElementById('phone_shell').classList.toggle('ui-hidden', this.uiHidden);
    };
    const skipBtn = document.getElementById('btn_intro_skip');
    if (skipBtn) skipBtn.onclick = () => this.skipIntroOrHold();
    const repClose = document.getElementById('btn_album_replay_close');
    if (repClose) repClose.onclick = () => this.closeAlbumVideoReplay();
    const repRestart = document.getElementById('btn_album_replay_restart');
    if (repRestart) {
      repRestart.onclick = () => {
        const v = document.getElementById('album_replay_video');
        if (v) {
          v.currentTime = 0;
          v.play().catch(() => {});
        }
      };
    }
    document.getElementById('lounge_tap_zone').onclick = () => {
      if (this.uiHidden) {
        this.uiHidden = false;
        document.getElementById('phone_shell').classList.remove('ui-hidden');
      } else if (this.dialogueQueue.length > 0 || !document.getElementById('lng_bubble').classList.contains('hidden')) {
        this._advanceDialogue();
      }
    };

    document.querySelectorAll('[data-lounge-dock]').forEach((btn) => {
      btn.onclick = () => {
        const act = btn.getAttribute('data-lounge-dock');
        if (act === 'order') this.openLoungeActionSheet('order');
        else if (act === 'gift') this.openLoungeActionSheet('gift');
        else if (act === 'bag') this.openBagModal();
        else if (act === 'cheki') this.executeLoungeAction('cheki');
        else if (act === 'reroll') {
          const err = Deck.reroll(this.state, this.master);
          if (err) {
            this.toast(err);
            this.audio.play('ui_denied');
            return;
          }
          this.audio.play('card_reroll', 0.35);
          this.save();
          this.renderLounge();
        } else if (act === 'profile') this.openProfileModal(this.state.visit_character);
        else if (act === 'leave') {
          if (Deck.joined(this.state, this.master) || Deck.endless(this.state)) {
            this.toast(this.t('现在正是难分难舍的时刻，无法离开♡', '今は離れられない♡'));
            return;
          }
          this.completeVisit(false);
        }
      };
    });

    // Modal close & popup dismiss
    document.getElementById('ach_popup').onclick = () => document.getElementById('ach_popup').classList.add('hidden');
    document.getElementById('btn_modal_close').onclick = () => this.closeModal();
    document.getElementById('modal_backdrop').onclick = (e) => {
      if (e.target.id === 'modal_backdrop') this.closeModal();
    };
  }
}

function tr_hungry_check(s, m) {
  return Life.cost_reason(s, Life.value(m, 'entry_hunger', 10) + Life.value(m, 'action_hunger', 2), m);
}

const app = new ConcafeMobileApp();
window.__CONCAFE_APP = app;
app.init();
