// Audio Manager supporting 1:1 original FLAC BGM, WAV SFX, jingles, and ducking
const SOUND_PATHS = {
  life_bite: 'assets/audio/food/bite.wav',
  life_crunch: 'assets/audio/food/crunch.wav',
  life_drink: 'assets/audio/food/drink.wav',
  life_light: 'assets/audio/life_light.wav',
  jingle_night: 'assets/audio/jingle/night.wav',
  jingle_morning: 'assets/audio/jingle/morning.wav',
  jingle_affection: 'assets/audio/jingle/affection.wav',
  jingle_promotion: 'assets/audio/jingle/promotion.wav',
  jingle_success: 'assets/audio/jingle/success.wav',
  ui_tap: 'assets/audio/ui_tap.wav',
  ui_confirm: 'assets/audio/ui_confirm.wav',
  ui_denied: 'assets/audio/ui_denied.wav',
  card_success: 'assets/audio/card_success.wav',
  card_failure_soft: 'assets/audio/card_failure_soft.wav',
  card_ero_success: 'assets/audio/card_ero_success.wav',
  card_draw: 'assets/audio/card_draw.wav',
  card_reroll: 'assets/audio/card_reroll.wav',
  gold_card: 'assets/audio/gold_card.wav',
  state_improved: 'assets/audio/state_improved.wav',
  result_complete: 'assets/audio/result_complete.wav',
  shop_purchase_el_v1: 'assets/audio/shop_purchase_el_v1.wav',
  reward_unlock: 'assets/audio/reward_unlock.wav',
  reveal_soft: 'assets/audio/reveal_soft.wav',
  arousal_overflow: 'assets/audio/arousal/arousal_overflow.wav',
  arousal_surge: 'assets/audio/arousal/arousal_surge.wav',
  arousal_break: 'assets/audio/arousal/arousal_break.wav',
  climax_1: 'assets/audio/climax/climax_1.wav',
  climax_2: 'assets/audio/climax/climax_2.wav',
  climax_finish: 'assets/audio/climax/finish.wav',
  climax_squirt: 'assets/audio/climax/squirt.wav',
  ach_unlock_1: 'assets/audio/achievement/unlock_1.wav',
  ach_unlock_2: 'assets/audio/achievement/unlock_2.wav',
  ach_unlock_3: 'assets/audio/achievement/unlock_3.wav',
  tally: 'assets/audio/tally.wav',
  time_up: 'assets/audio/time_up.wav',
  work_pump: 'assets/audio/work/pump.wav',
  work_sparkle: 'assets/audio/work/sparkle.wav',
  work_coin_1: 'assets/audio/work/coin_1.wav',
  work_ding: 'assets/audio/work/ding.wav',
  work_fever: 'assets/audio/work/fever.wav',
  work_rush: 'assets/audio/work/rush.wav',
  work_splash_on: 'assets/audio/work/splash_on.wav',
  work_pop_1: 'assets/audio/work/pop_1.wav',
};

export class AudioManager {
  constructor() {
    this.enabled = true;
    this.musicVolume = 0.18;
    this.bgm = new Audio();
    this.bgm.loop = true;
    this.bgm.preload = 'auto';
    this.currentBgmPath = '';
    this.unlocked = false;
    this.duckFactor = 1;
  }

  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    if (this.enabled && this.currentBgmPath && this.bgm.paused) {
      this.bgm.play().catch(() => {});
    }
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (!this.enabled) {
      this.bgm.pause();
    } else if (this.currentBgmPath) {
      this.bgm.volume = this.musicVolume * this.duckFactor;
      this.bgm.play().catch(() => {});
    }
  }

  setMusicVolume(v) {
    this.musicVolume = Math.max(0, Math.min(1, v));
    this.bgm.volume = this.musicVolume * this.duckFactor;
  }

  playBgm(relPath, volOverride = null) {
    if (!relPath) {
      this.currentBgmPath = '';
      this.bgm.pause();
      return;
    }
    const clean = relPath.replace(/^\/+/, '');
    const targetVol = (volOverride != null ? volOverride : this.musicVolume) * this.duckFactor;
    if (this.currentBgmPath === clean) {
      this.bgm.volume = targetVol;
      if (this.enabled && this.bgm.paused) this.bgm.play().catch(() => {});
      return;
    }
    this.currentBgmPath = clean;
    this.bgm.src = './' + clean;
    this.bgm.volume = targetVol;
    if (this.enabled) {
      this.bgm.play().catch(() => {});
    }
  }

  stopBgm() {
    this.currentBgmPath = '';
    this.bgm.pause();
  }

  duck(seconds = 2.4) {
    this.duckFactor = 0.28;
    this.bgm.volume = this.musicVolume * this.duckFactor;
    clearTimeout(this._duckTimer);
    this._duckTimer = setTimeout(() => {
      this.duckFactor = 1;
      this.bgm.volume = this.musicVolume;
    }, seconds * 1000);
  }

  play(id, vol = 0.4) {
    if (!this.enabled) return;
    const rel = SOUND_PATHS[id];
    if (!rel) return;
    if (id.startsWith('jingle_')) this.duck(2.6);
    this.playPath(rel, vol);
  }

  playPath(relPath, vol = 0.4) {
    if (!this.enabled || !relPath) return;
    try {
      const a = new Audio('./' + relPath.replace(/^\/+/, ''));
      a.volume = Math.max(0, Math.min(1, vol));
      a.play().catch(() => {});
    } catch {
      // Ignore autoplay errors prior to user interaction
    }
  }
}
