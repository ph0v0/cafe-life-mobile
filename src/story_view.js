// Visual Novel Story, Prologue Bet & Wedding Epilogue Player (scripts/story.luau + data/story_steps.json)
import { Rules, StoryRules } from './rules/core_rules.js';

export class StoryController {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('story_root');
    this.active = false;
    this.queue = [];
    this.steps = [];
    this.idx = 0;
    this.branch = '';
    this.prologueAffection = 0;
    this.onComplete = null;
  }

  t(zh, ja) {
    return this.app.lang === 'ja' ? ja : zh;
  }

  async playScenes(sceneIds, onComplete) {
    // Ensure kirara data is loaded if prologue plays
    if (sceneIds.some((s) => s.includes('prologue') || s.includes('kirara'))) {
      await this.app.ensureCastLoaded(StoryRules.PROLOGUE_CAST);
    }
    this.active = true;
    this.queue = [...sceneIds];
    this.prologueAffection = 0;
    this.onComplete = onComplete;
    this.app.showScreen('story');
    this._nextScene();
  }

  _nextScene() {
    if (this.queue.length === 0) {
      this.finishAll();
      return;
    }
    const sceneId = this.queue.shift();
    const all = Object.values(this.app.master.StorySteps || {})
      .filter((r) => r.scene === sceneId)
      .sort((a, b) => a.step - b.step);
    if (all.length === 0) {
      this._nextScene();
      return;
    }
    this.currentSceneId = sceneId;
    this.steps = all;
    this.idx = 0;
    this.branch = '';
    this._showStep();
  }

  _showStep() {
    while (this.idx < this.steps.length) {
      const st = this.steps[this.idx];
      if (st.only_branch && st.only_branch !== this.branch) {
        this.idx += 1;
        continue;
      }

      // Apply media / background / music directives
      if (st.music_stop) this.app.audio.stopBgm();
      if (st.music) this.app.audio.playBgm(st.music, 0.18);
      if (st.sound) this.app.audio.playPath(st.sound, 0.42);

      if (st.bg_off) {
        this.app.setBackground('assets/backgrounds/districts/harbor-night.jpg');
      }
      if (st.background) {
        this.app.setBackground(st.background);
      }
      if (st.image) {
        this.app.setBackground(st.image);
      }
      if (st.video) {
        this.app.showCharacterStage(StoryRules.PROLOGUE_CAST, 'idle', st.video);
      } else if (st.style !== 'lounge') {
        this.app.hideCharacterStage();
      }

      // Pure wait/directive step without text or choices
      if (!st.text && (!st.choices || st.choices.length === 0)) {
        this.idx += 1;
        continue;
      }

      const showAzazel = st.speaker === 'azazel' || (st.name && (st.name.includes('アザゼル') || st.name.includes('阿撒泻勒')));
      const speakerLabel =
        st.name ||
        (st.speaker === 'her'
          ? this.app.master.Characters[StoryRules.PROLOGUE_CAST]?.name || '？？？'
          : st.speaker === 'you'
            ? this.app.state.player_name || this.t('你', 'あなた')
            : st.speaker === 'azazel'
              ? this.t('恶魔 阿撒泻勒', '悪魔アザゼル')
              : '');

      const bodyText = Rules.personalize(this.app.state, st.text || st.hint || '', this.app.master, StoryRules.PROLOGUE_CAST);

      this.root.innerHTML = `
        <div class="story-top-controls">
          <button id="btn_story_skip" class="pill-sub-btn">${this.t('跳过剧情 ⏭', 'スキップ ⏭')}</button>
        </div>

        ${showAzazel ? `<img class="story-portrait-img" src="./assets/story/azazel.png" alt="" />` : '<div style="flex:1"></div>'}

        ${
          st.choices && st.choices.length > 0
            ? `
          <div class="story-choices">
            ${st.choices
              .map(
                (c, i) => `
              <button class="story-choice-btn" data-choice-idx="${i}">
                <span>🃏 ${Rules.personalize(this.app.state, c.label, this.app.master, StoryRules.PROLOGUE_CAST)}</span>
                ${c.effect ? `<small>${c.effect}</small>` : ''}
              </button>
            `
              )
              .join('')}
          </div>
        `
            : ''
        }

        <div id="story_advance_box" class="story-box glass-card">
          <div>
            ${speakerLabel ? `<div class="story-speaker">${speakerLabel}</div>` : ''}
            <p class="story-text">${bodyText}</p>
          </div>
          ${
            !st.choices || st.choices.length === 0
              ? `<span style="align-self:flex-end;font-size:11px;color:var(--gold);margin-top:8px">${this.t('点击继续 ▾', 'タップで次へ ▾')}</span>`
              : ''
          }
        </div>
      `;

      this.root.querySelector('#btn_story_skip').onclick = (e) => {
        e.stopPropagation();
        this.app.audio.play('ui_tap');
        this.finishAll();
      };

      if (st.choices && st.choices.length > 0) {
        this.root.querySelectorAll('[data-choice-idx]').forEach((btn) => {
          btn.onclick = () => {
            const c = st.choices[Number(btn.getAttribute('data-choice-idx'))];
            this.branch = c.branch || '';
            if (c.affection) this.prologueAffection += c.affection;
            else if (c.effect && /\+(\d+)/.test(c.effect)) this.prologueAffection += Number(/(\d+)/.exec(c.effect)[1]);
            this.app.audio.play('card_success', 0.35);
            this.idx += 1;
            this._showStep();
          };
        });
      } else {
        this.root.querySelector('#story_advance_box').onclick = () => {
          this.app.audio.play('ui_tap', 0.25);
          this.idx += 1;
          this._showStep();
        };
      }
      return;
    }

    // Current scene finished
    this._nextScene();
  }

  finishAll() {
    this.active = false;
    this.queue = [];
    this.app.hideCharacterStage();
    const cb = this.onComplete;
    this.onComplete = null;
    if (cb) cb(this.prologueAffection);
  }
}
