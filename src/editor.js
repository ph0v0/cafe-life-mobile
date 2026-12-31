import {
  ASPECT_PROFILES,
  DEFAULT_VIDEO_ANCHORS,
  normalizeEntry,
  computeVideoBox,
} from './video_framing.js';

const CAST_NAMES = {
  clara: '克拉拉',
  emma: '艾玛',
  sophia: '索菲亚',
};

const POSE_LABELS = {
  'idle': ['待机 (日常)', 'sitting'],
  'idle-aroused': ['待机 (心动脸红)', 'sitting'],
  'smile': ['表情：微笑反应', 'sitting'],
  'blush': ['表情：羞涩反应', 'sitting'],
  'chuckle': ['表情：轻笑反应', 'sitting'],
  'breasts-loop': ['动作：揉胸特写', 'closeup'],
  'mopen-loop': ['动作：M字开腿', 'pose_m'],
  'hug-loop': ['动作：紧紧拥抱', 'embrace'],
  'kiss-loop': ['动作：温柔亲吻', 'kiss'],
  'deep-kiss-loop': ['动作：缠绵深吻', 'deep_kiss'],
  'back-loop': ['动作：后背四肢着地', 'back'],
};

function parseVideoMeta(relPath) {
  const file = relPath.split('/').pop().replace('.mp4', '');
  const dashIdx = file.indexOf('-');
  const castId = dashIdx > 0 ? file.slice(0, dashIdx) : 'clara';
  const suffix = dashIdx > 0 ? file.slice(dashIdx + 1) : file;
  const [poseLabel, cameraGroup] = POSE_LABELS[suffix] || [suffix, suffix];
  return {
    relPath,
    file: file + '.mp4',
    castId,
    castName: CAST_NAMES[castId] || castId,
    suffix,
    poseLabel,
    cameraGroup: `${castId}:${cameraGroup}`,
  };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function round4(v) {
  return Math.round(v * 10000) / 10000;
}

class VideoAnchorEditor {
  constructor() {
    this.videoKeys = Object.keys(DEFAULT_VIDEO_ANCHORS.videos);
    this.metaList = this.videoKeys.map(parseVideoMeta);
    this.config = { version: 1, videos: {} };
    for (const k of this.videoKeys) {
      this.config.videos[k] = normalizeEntry(DEFAULT_VIDEO_ANCHORS.videos[k]);
    }

    this.castFilter = 'all';
    this.selectedVideo = this.videoKeys[0];
    this.activeProfileId = 'standard'; // 'compact' | 'standard' | 'tall' | 'ultratall' | '' (free preview)
    this.vpWidth = 390;
    this.vpHeight = 844;
    this.uiMode = 'cards'; // 'cards' | 'bubble'
    this.xrayOn = true;
    this.showCrosshair = true;
    this.modifiedSet = new Set();

    this.channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('concafe_video_anchors') : null;

    this.stageVideo = document.getElementById('ed_stage_video');
    this.srcVideo = document.getElementById('ed_src_video');
    this.phoneFrame = document.getElementById('ed_phone_frame');
  }

  async init() {
    await this.loadServerConfig();
    this.renderProfilePills();
    this.renderVideoList();
    this.bindEvents();
    this.selectVideo(this.selectedVideo);
    this.fitPhoneFrameToWorkspace();
    window.addEventListener('resize', () => this.fitPhoneFrameToWorkspace());
  }

  async loadServerConfig() {
    try {
      const res = await fetch(`./src/video_anchors.json?t=${Date.now()}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.videos) {
          for (const [k, v] of Object.entries(data.videos)) {
            this.config.videos[k] = normalizeEntry(v);
            if (!this.videoKeys.includes(k)) {
              this.videoKeys.push(k);
              this.metaList.push(parseVideoMeta(k));
            }
          }
        }
      }
    } catch (e) {
      console.warn('Using default video anchors:', e);
    }
  }

  broadcastLive() {
    if (this.channel) {
      try {
        this.channel.postMessage(this.config);
      } catch {
        // Ignore broadcast error
      }
    }
  }

  currentEntry() {
    if (!this.config.videos[this.selectedVideo]) {
      this.config.videos[this.selectedVideo] = normalizeEntry(DEFAULT_VIDEO_ANCHORS.videos[this.selectedVideo]);
    }
    return this.config.videos[this.selectedVideo];
  }

  editableProfileId() {
    if (this.activeProfileId) return this.activeProfileId;
    // If user typed custom WxH, map edits to the nearest aspect-ratio profile
    const ratio = this.vpHeight / Math.max(1, this.vpWidth);
    let best = ASPECT_PROFILES[0];
    let bestDist = Infinity;
    for (const p of ASPECT_PROFILES) {
      const d = Math.abs(p.ratio - ratio);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best.id;
  }

  renderProfilePills() {
    const box = document.getElementById('ed_profile_pills');
    box.innerHTML = ASPECT_PROFILES.map(
      (p) => `
      <button class="ed-prof-btn ${this.activeProfileId === p.id ? 'active' : ''}" data-prof="${p.id}">
        <strong>${p.label}</strong>
        <small>${p.width}×${p.height}</small>
      </button>
    `
    ).join('');

    box.querySelectorAll('[data-prof]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-prof');
        const p = ASPECT_PROFILES.find((x) => x.id === id);
        if (!p) return;
        this.activeProfileId = p.id;
        this.vpWidth = p.width;
        this.vpHeight = p.height;
        document.getElementById('inp_vp_w').value = p.width;
        document.getElementById('inp_vp_h').value = p.height;
        this.renderProfilePills();
        this.fitPhoneFrameToWorkspace();
        this.refreshAll();
      };
    });
  }

  renderVideoList() {
    const listEl = document.getElementById('ed_video_list');
    const items = this.metaList.filter((m) => this.castFilter === 'all' || m.castId === this.castFilter);
    listEl.innerHTML = items
      .map((m) => {
        const e = this.config.videos[m.relPath];
        const p = e.profiles[this.editableProfileId()] || e.profiles.standard;
        const dirty = this.modifiedSet.has(m.relPath);
        return `
          <button class="ed-vid-item ${m.relPath === this.selectedVideo ? 'active' : ''}" data-vid="${m.relPath}">
            <div style="min-width:0">
              <span class="ed-vid-title">${dirty ? '● ' : ''}${m.castName} · ${m.poseLabel}</span>
              <span class="ed-vid-file">${m.file}</span>
            </div>
            <span class="ed-vid-badge">${p.scale.toFixed(2)}x</span>
          </button>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-vid]').forEach((btn) => {
      btn.onclick = () => this.selectVideo(btn.getAttribute('data-vid'));
    });
  }

  selectVideo(relPath) {
    this.selectedVideo = relPath;
    const meta = parseVideoMeta(relPath);
    document.getElementById('ed_hud_cast').textContent = meta.castName;
    document.getElementById('ed_bubble_name').textContent = meta.castName;
    document.getElementById('ed_hud_pose').textContent = meta.poseLabel.replace(/^(动作：|表情：)/, '');

    const srcUrl = './' + relPath;
    this.stageVideo.src = srcUrl;
    this.srcVideo.src = srcUrl;
    this.stageVideo.play().catch(() => {});
    this.srcVideo.play().catch(() => {});

    this.stageVideo.onloadedmetadata = () => this.refreshAll();
    this.renderVideoList();
    this.refreshAll();
  }

  fitPhoneFrameToWorkspace() {
    const wrap = document.getElementById('ed_stage_wrap');
    this.phoneFrame.style.width = `${this.vpWidth}px`;
    this.phoneFrame.style.height = `${this.vpHeight}px`;

    const availW = Math.max(280, wrap.clientWidth - 28);
    const availH = Math.max(420, wrap.clientHeight - 28);
    const scale = Math.min(1, availW / this.vpWidth, availH / this.vpHeight);
    this._previewCssScale = scale;
    this.phoneFrame.style.transform = `scale(${scale.toFixed(4)})`;

    const ratio19 = ((this.vpHeight / Math.max(1, this.vpWidth)) * 9).toFixed(1);
    document.getElementById('lbl_vp_ratio').textContent = `(${ratio19}:9)`;
  }

  measureHudBottom() {
    const lHud = document.getElementById('ed_lounge_hud');
    if (lHud && lHud.offsetHeight > 0) {
      return lHud.offsetTop + lHud.offsetHeight;
    }
    return 136;
  }

  refreshAll() {
    const entry = this.currentEntry();
    const profId = this.editableProfileId();
    const profObj = ASPECT_PROFILES.find((p) => p.id === profId);
    document.getElementById('lbl_cur_profile_title').textContent = this.activeProfileId
      ? `📐 2. 档位参数：${profObj ? profObj.label : profId}`
      : `📐 2. 自由尺寸插值 (写入最近档位：${profObj ? profObj.label : profId})`;

    const hudBottom = this.measureHudBottom();
    const videoAspect =
      this.stageVideo.videoWidth > 0 && this.stageVideo.videoHeight > 0
        ? this.stageVideo.videoWidth / this.stageVideo.videoHeight
        : 16 / 9;

    const box = computeVideoBox({
      entry,
      W: this.vpWidth,
      H: this.vpHeight,
      hudBottom,
      videoAspect,
      exactProfileId: this.activeProfileId,
    });

    // 1. Update simulated phone video element
    this.stageVideo.style.width = `${box.width}px`;
    this.stageVideo.style.height = `${box.height}px`;
    this.stageVideo.style.left = `${box.left}px`;
    this.stageVideo.style.top = `${box.top}px`;

    // 2. Update X-ray guide lines & screen crosshair
    document.getElementById('ed_line_top').style.top = `${Math.round(hudBottom)}px`;
    document.getElementById('ed_line_bottom').style.top = `${Math.round(box.bottomCoverTop)}px`;
    const cross = document.getElementById('ed_screen_crosshair');
    cross.style.left = `${box.targetX.toFixed(1)}px`;
    cross.style.top = `${box.targetY.toFixed(1)}px`;
    cross.style.display = this.showCrosshair ? 'block' : 'none';

    // 3. Update 16:9 source monitor anchor pin & green crop rectangle
    const pin = document.getElementById('src_anchor_pin');
    pin.style.left = `${(entry.anchorX * 100).toFixed(2)}%`;
    pin.style.top = `${(entry.anchorY * 100).toFixed(2)}%`;

    const crop = document.getElementById('src_crop_rect');
    const visLeftFrac = (0 - box.left) / Math.max(1, box.width);
    const visTopFrac = (0 - box.top) / Math.max(1, box.height);
    const visWFrac = this.vpWidth / Math.max(1, box.width);
    const visHFrac = this.vpHeight / Math.max(1, box.height);
    crop.style.left = `${(visLeftFrac * 100).toFixed(2)}%`;
    crop.style.top = `${(visTopFrac * 100).toFixed(2)}%`;
    crop.style.width = `${(visWFrac * 100).toFixed(2)}%`;
    crop.style.height = `${(visHFrac * 100).toFixed(2)}%`;

    // 4. Safety boundary diagnostics
    const warnings = [];
    if (box.left > 0) warnings.push(`左侧露边 ${box.left}px`);
    if (box.left + box.width < this.vpWidth) warnings.push(`右侧露边 ${this.vpWidth - (box.left + box.width)}px`);
    if (box.top > hudBottom) warnings.push(`顶边低于顶栏 ${Math.round(box.top - hudBottom)}px`);
    if (box.top + box.height < box.bottomCoverTop) {
      warnings.push(`底边高于下方卡牌区 ${Math.round(box.bottomCoverTop - (box.top + box.height))}px (下半身穿帮)`);
    }
    const safetyEl = document.getElementById('ed_safety_msg');
    if (warnings.length === 0) {
      safetyEl.className = 'safety-ok';
      safetyEl.textContent = `✅ 四边安全覆盖 · 视频底边深入下方UI遮挡区 +${Math.round(box.top + box.height - box.bottomCoverTop)}px`;
    } else {
      safetyEl.className = 'safety-warn';
      safetyEl.textContent = `⚠ 注意：${warnings.join(' · ')}`;
    }

    // 5. Sync right-hand sliders & number inputs
    const editP = entry.profiles[profId];
    this._setPair('ax', entry.anchorX);
    this._setPair('ay', entry.anchorY);
    this._setPair('scale', editP.scale);
    this._setPair('sx', editP.screenX);
    this._setPair('sy', editP.screenY);
  }

  _setPair(key, val) {
    const r = document.getElementById(`rng_${key}`);
    const n = document.getElementById(`num_${key}`);
    if (r) r.value = round4(val);
    if (n && document.activeElement !== n) n.value = round4(val);
  }

  markDirty() {
    this.modifiedSet.add(this.selectedVideo);
    this.renderVideoList();
    this.broadcastLive();
  }

  updateAnchor(newAx, newAy, keepVisualPosition = true) {
    const entry = this.currentEntry();
    const ax = round4(clamp(newAx, 0, 1));
    const ay = round4(clamp(newAy, 0, 1));
    const dAx = ax - entry.anchorX;
    const dAy = ay - entry.anchorY;

    if (keepVisualPosition) {
      // Shift screenX/screenY across profiles so moving the pivot pin doesn't jump the video frame
      const hudBottom = this.measureHudBottom();
      const videoAspect =
        this.stageVideo.videoWidth > 0 && this.stageVideo.videoHeight > 0
          ? this.stageVideo.videoWidth / this.stageVideo.videoHeight
          : 16 / 9;
      for (const p of ASPECT_PROFILES) {
        const pr = entry.profiles[p.id];
        const stageSpan = Math.max(200, p.height - (hudBottom - 2));
        const vH = stageSpan * pr.scale;
        const vW = vH * videoAspect;
        pr.screenX = round4(pr.screenX + (dAx * vW) / p.width);
        pr.screenY = round4(pr.screenY + dAy * pr.scale);
      }
    }

    entry.anchorX = ax;
    entry.anchorY = ay;
    this.markDirty();
    this.refreshAll();
  }

  updateProfileField(field, value) {
    const entry = this.currentEntry();
    const profId = this.editableProfileId();
    const pr = entry.profiles[profId];
    if (field === 'scale') pr.scale = round4(clamp(value, 0.35, 3.0));
    else if (field === 'screenX') pr.screenX = round4(clamp(value, -1.0, 2.0));
    else if (field === 'screenY') pr.screenY = round4(clamp(value, -1.0, 2.0));
    this.markDirty();
    this.refreshAll();
  }

  bindEvents() {
    // Cast filter tabs
    document.querySelectorAll('#ed_cast_tabs [data-cast]').forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll('#ed_cast_tabs [data-cast]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.castFilter = btn.getAttribute('data-cast');
        this.renderVideoList();
      };
    });

    // Custom W x H inputs
    const onCustomDim = () => {
      const w = clamp(Number(document.getElementById('inp_vp_w').value) || 390, 300, 640);
      const h = clamp(Number(document.getElementById('inp_vp_h').value) || 844, 520, 1200);
      this.vpWidth = w;
      this.vpHeight = h;
      const exact = ASPECT_PROFILES.find((p) => p.width === w && p.height === h);
      this.activeProfileId = exact ? exact.id : '';
      this.renderProfilePills();
      this.fitPhoneFrameToWorkspace();
      this.refreshAll();
    };
    document.getElementById('inp_vp_w').onchange = onCustomDim;
    document.getElementById('inp_vp_h').onchange = onCustomDim;

    // UI preview toggles
    const btnCards = document.getElementById('tog_ui_cards');
    const btnBubble = document.getElementById('tog_ui_bubble');
    btnCards.onclick = () => {
      this.uiMode = 'cards';
      btnCards.classList.add('on');
      btnBubble.classList.remove('on');
      document.getElementById('ed_sim_hand').classList.remove('hidden');
      document.getElementById('ed_sim_bubble').classList.add('hidden');
    };
    btnBubble.onclick = () => {
      this.uiMode = 'bubble';
      btnBubble.classList.add('on');
      btnCards.classList.remove('on');
      document.getElementById('ed_sim_bubble').classList.remove('hidden');
      document.getElementById('ed_sim_hand').classList.add('hidden');
    };

    const btnXray = document.getElementById('tog_xray');
    btnXray.onclick = () => {
      this.xrayOn = !this.xrayOn;
      btnXray.classList.toggle('on', this.xrayOn);
      this.phoneFrame.classList.toggle('xray-on', this.xrayOn);
    };

    const btnCross = document.getElementById('tog_crosshair');
    btnCross.onclick = () => {
      this.showCrosshair = !this.showCrosshair;
      btnCross.classList.toggle('on', this.showCrosshair);
      this.refreshAll();
    };

    // Direct mouse drag & wheel zoom on phone preview surface
    const surface = document.getElementById('ed_drag_surface');
    let draggingStage = false;
    let startX = 0;
    let startY = 0;
    let origSx = 0.5;
    let origSy = 0.2;

    surface.addEventListener('pointerdown', (e) => {
      surface.setPointerCapture(e.pointerId);
      draggingStage = true;
      startX = e.clientX;
      startY = e.clientY;
      const pr = this.currentEntry().profiles[this.editableProfileId()];
      origSx = pr.screenX;
      origSy = pr.screenY;
    });

    surface.addEventListener('pointermove', (e) => {
      if (!draggingStage) return;
      const cssScale = this._previewCssScale || 1;
      const dx = (e.clientX - startX) / cssScale;
      const dy = (e.clientY - startY) / cssScale;
      const hudBottom = this.measureHudBottom();
      const stageSpan = Math.max(200, this.vpHeight - (hudBottom - 2));
      const pr = this.currentEntry().profiles[this.editableProfileId()];
      pr.screenX = round4(origSx + dx / this.vpWidth);
      pr.screenY = round4(origSy + dy / stageSpan);
      this.markDirty();
      this.refreshAll();
    });

    const stopStageDrag = () => {
      draggingStage = false;
    };
    surface.addEventListener('pointerup', stopStageDrag);
    surface.addEventListener('pointercancel', stopStageDrag);

    surface.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const pr = this.currentEntry().profiles[this.editableProfileId()];
        const delta = e.deltaY < 0 ? 0.025 : -0.025;
        this.updateProfileField('scale', pr.scale + delta);
      },
      { passive: false }
    );

    // 16:9 Source Monitor click/drag anchor picker
    const mon = document.getElementById('src_monitor_box');
    let draggingAnchor = false;
    const pickFromMonitor = (e) => {
      const r = mon.getBoundingClientRect();
      const ax = clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
      const ay = clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1);
      const keep = document.getElementById('chk_keep_pos').checked;
      this.updateAnchor(ax, ay, keep);
    };
    mon.addEventListener('pointerdown', (e) => {
      mon.setPointerCapture(e.pointerId);
      draggingAnchor = true;
      pickFromMonitor(e);
    });
    mon.addEventListener('pointermove', (e) => {
      if (draggingAnchor) pickFromMonitor(e);
    });
    mon.addEventListener('pointerup', () => (draggingAnchor = false));
    mon.addEventListener('pointercancel', () => (draggingAnchor = false));

    // Sliders & number inputs
    const bindPair = (key, onVal) => {
      const rng = document.getElementById(`rng_${key}`);
      const num = document.getElementById(`num_${key}`);
      rng.oninput = () => onVal(Number(rng.value));
      num.onchange = () => onVal(Number(num.value));
    };
    bindPair('ax', (v) => this.updateAnchor(v, this.currentEntry().anchorY, document.getElementById('chk_keep_pos').checked));
    bindPair('ay', (v) => this.updateAnchor(this.currentEntry().anchorX, v, document.getElementById('chk_keep_pos').checked));
    bindPair('scale', (v) => this.updateProfileField('scale', v));
    bindPair('sx', (v) => this.updateProfileField('screenX', v));
    bindPair('sy', (v) => this.updateProfileField('screenY', v));

    // Quick snap buttons
    document.getElementById('btn_snap_face_center').onclick = () => this.updateProfileField('screenX', 0.5);
    document.getElementById('btn_center_sx').onclick = () => this.updateProfileField('screenX', 0.5);
    document.getElementById('btn_reset_scale').onclick = () => this.updateProfileField('scale', 1.0);
    document.getElementById('btn_align_top').onclick = () => {
      const e = this.currentEntry();
      const pr = e.profiles[this.editableProfileId()];
      this.updateProfileField('screenY', e.anchorY * pr.scale);
    };

    // Batch sync buttons
    document.getElementById('btn_copy_all_profiles').onclick = () => {
      const e = this.currentEntry();
      const src = e.profiles[this.editableProfileId()];
      for (const p of ASPECT_PROFILES) {
        e.profiles[p.id] = { ...src };
      }
      this.markDirty();
      this.refreshAll();
      this.setStatus('✓ 已将当前档位参数同步至本视频全部 4 种屏比');
    };

    document.getElementById('btn_copy_same_group').onclick = () => {
      const curMeta = parseVideoMeta(this.selectedVideo);
      const srcEntry = JSON.parse(JSON.stringify(this.currentEntry()));
      let count = 0;
      for (const m of this.metaList) {
        if (m.cameraGroup === curMeta.cameraGroup && m.relPath !== this.selectedVideo) {
          this.config.videos[m.relPath] = JSON.parse(JSON.stringify(srcEntry));
          this.modifiedSet.add(m.relPath);
          count += 1;
        }
      }
      this.renderVideoList();
      this.broadcastLive();
      this.setStatus(`✓ 已同步到 ${curMeta.castName} 同机位其余 ${count} 支视频`);
    };

    document.getElementById('btn_reset_video').onclick = () => {
      this.config.videos[this.selectedVideo] = normalizeEntry(DEFAULT_VIDEO_ANCHORS.videos[this.selectedVideo]);
      this.markDirty();
      this.refreshAll();
      this.setStatus('↺ 已恢复当前视频默认参数');
    };

    // Save Local & Publish Online & Export/Import
    document.getElementById('btn_save_local').onclick = () => this.saveToServer(false);
    document.getElementById('btn_publish_online').onclick = () => this.saveToServer(true);

    document.getElementById('btn_export_json').onclick = () => {
      const blob = new Blob([JSON.stringify(this.config, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'video_anchors.json';
      a.click();
    };

    const fileInp = document.getElementById('inp_import_file');
    document.getElementById('btn_import_json').onclick = () => fileInp.click();
    fileInp.onchange = async () => {
      const f = fileInp.files?.[0];
      if (!f) return;
      try {
        const txt = await f.text();
        const data = JSON.parse(txt);
        if (!data || !data.videos) throw new Error('格式无效');
        for (const [k, v] of Object.entries(data.videos)) {
          this.config.videos[k] = normalizeEntry(v);
          this.modifiedSet.add(k);
        }
        this.renderVideoList();
        this.refreshAll();
        this.broadcastLive();
        this.setStatus('✓ 已成功导入 JSON 配置（请点击保存写入项目）');
      } catch (err) {
        this.setStatus(`❌ 导入失败: ${err.message}`, true);
      }
    };
  }

  setStatus(msg, isError = false) {
    const el = document.getElementById('ed_save_status');
    el.style.color = isError ? '#ff9db2' : '#9ef0c0';
    el.textContent = msg;
  }

  async saveToServer(publishOnline = false) {
    const endpoint = publishOnline ? './api/publish-anchors' : './api/video-anchors';
    this.setStatus(publishOnline ? '⏳ 正在保存并推送到 GitHub Pages…' : '⏳ 正在写入本地项目配置…');
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.config),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      this.modifiedSet.clear();
      this.renderVideoList();
      this.broadcastLive();
      this.setStatus(
        publishOnline
          ? data.pushed
            ? '🚀 已保存并推送到 GitHub Pages（约30秒CDN刷新生效）！'
            : '✓ 本地与线上配置已是最新！'
          : '✓ 已写入 public/src/video_anchors.json，本地与局域网立即生效！'
      );
    } catch (err) {
      this.setStatus(`❌ 保存失败（仅本地 node server.mjs 支持直写）: ${err.message}`, true);
    }
  }
}

const editor = new VideoAnchorEditor();
window.__VIDEO_EDITOR = editor;
editor.init();
