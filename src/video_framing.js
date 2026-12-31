// Shared Multi-Aspect-Ratio Video Anchor & Scale Framing Engine
// Used identically by both the live game (`app.js`) and the local visual editor (`editor.js`)

export const ASPECT_PROFILES = [
  {
    id: 'compact',
    label: '紧凑屏 16:9',
    device: 'iPhone SE (375×667)',
    width: 375,
    height: 667,
    ratio: 667 / 375, // 1.7787
  },
  {
    id: 'standard',
    label: '标准屏 19.5:9',
    device: 'iPhone 14/15 (390×844)',
    width: 390,
    height: 844,
    ratio: 844 / 390, // 2.1641
  },
  {
    id: 'tall',
    label: '主流长屏 20.5:9',
    device: '安卓旗舰 / Pro Max (390×900)',
    width: 390,
    height: 900,
    ratio: 900 / 390, // 2.3077
  },
  {
    id: 'ultratall',
    label: '超长屏 21:9+',
    device: '超长全面屏 (380×960)',
    width: 380,
    height: 960,
    ratio: 960 / 380, // 2.5263
  },
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function makeEntry(anchorX, anchorY = 0.22, scale = 1.0, screenY = null) {
  const sy = screenY != null ? screenY : Number((anchorY * scale).toFixed(4));
  return {
    anchorX,
    anchorY,
    profiles: {
      compact: { scale, screenX: 0.5, screenY: sy },
      standard: { scale, screenX: 0.5, screenY: sy },
      tall: { scale, screenX: 0.5, screenY: sy },
      ultratall: { scale, screenX: 0.5, screenY: sy },
    },
  };
}

export const DEFAULT_VIDEO_ANCHORS = {
  version: 1,
  videos: {
    'assets/videos/clara-idle.mp4': makeEntry(0.5, 0.21, 1.0),
    'assets/videos/clara-idle-aroused.mp4': makeEntry(0.5, 0.21, 1.0),
    'assets/videos/clara-smile.mp4': makeEntry(0.5, 0.21, 1.0),
    'assets/videos/clara-blush.mp4': makeEntry(0.5, 0.21, 1.0),
    'assets/videos/clara-chuckle.mp4': makeEntry(0.5, 0.21, 1.0),
    'assets/videos/clara-breasts-loop.mp4': makeEntry(0.505, 0.22, 1.0),
    'assets/videos/clara-mopen-loop.mp4': makeEntry(0.505, 0.2, 1.0),
    'assets/videos/clara-hug-loop.mp4': makeEntry(0.51, 0.25, 1.0),
    'assets/videos/clara-kiss-loop.mp4': makeEntry(0.5, 0.26, 1.0),
    'assets/videos/clara-deep-kiss-loop.mp4': makeEntry(0.44, 0.26, 1.0),
    'assets/videos/clara-back-loop.mp4': makeEntry(0.47, 0.22, 1.0),

    'assets/videos/emma-idle.mp4': makeEntry(0.53, 0.21, 1.0),
    'assets/videos/emma-idle-aroused.mp4': makeEntry(0.53, 0.21, 1.0),
    'assets/videos/emma-smile.mp4': makeEntry(0.53, 0.21, 1.0),
    'assets/videos/emma-blush.mp4': makeEntry(0.53, 0.21, 1.0),
    'assets/videos/emma-chuckle.mp4': makeEntry(0.53, 0.21, 1.0),
    'assets/videos/emma-breasts-loop.mp4': makeEntry(0.53, 0.22, 1.0),
    'assets/videos/emma-mopen-loop.mp4': makeEntry(0.53, 0.2, 1.0),
    'assets/videos/emma-hug-loop.mp4': makeEntry(0.49, 0.25, 1.0),
    'assets/videos/emma-kiss-loop.mp4': makeEntry(0.46, 0.26, 1.0),
    'assets/videos/emma-deep-kiss-loop.mp4': makeEntry(0.46, 0.26, 1.0),
    'assets/videos/emma-back-loop.mp4': makeEntry(0.5, 0.22, 1.0),

    'assets/videos/sophia-idle.mp4': makeEntry(0.46, 0.21, 1.0),
    'assets/videos/sophia-idle-aroused.mp4': makeEntry(0.46, 0.21, 1.0),
    'assets/videos/sophia-smile.mp4': makeEntry(0.46, 0.21, 1.0),
    'assets/videos/sophia-blush.mp4': makeEntry(0.46, 0.21, 1.0),
    'assets/videos/sophia-chuckle.mp4': makeEntry(0.46, 0.21, 1.0),
    'assets/videos/sophia-breasts-loop.mp4': makeEntry(0.46, 0.22, 1.0),
    'assets/videos/sophia-mopen-loop.mp4': makeEntry(0.51, 0.2, 1.0),
    'assets/videos/sophia-hug-loop.mp4': makeEntry(0.48, 0.25, 1.0),
    'assets/videos/sophia-kiss-loop.mp4': makeEntry(0.45, 0.26, 1.0),
    'assets/videos/sophia-deep-kiss-loop.mp4': makeEntry(0.43, 0.26, 1.0),
    'assets/videos/sophia-back-loop.mp4': makeEntry(0.46, 0.22, 1.0),
  },
};

export function normalizeEntry(rawEntry, fallbackBounds = null) {
  let fallbackAx = 0.5;
  let fallbackAy = 0.22;
  if (fallbackBounds && fallbackBounds.length >= 4) {
    fallbackAx =
      fallbackBounds[0] + fallbackBounds[2] <= 1.05
        ? fallbackBounds[0] + fallbackBounds[2] * 0.5
        : (fallbackBounds[0] + fallbackBounds[2]) * 0.5;
    fallbackAx = clamp(fallbackAx, 0.15, 0.85);
  }
  if (!rawEntry) return makeEntry(fallbackAx, fallbackAy, 1.0);
  const anchorX = Number.isFinite(rawEntry.anchorX) ? rawEntry.anchorX : fallbackAx;
  const anchorY = Number.isFinite(rawEntry.anchorY) ? rawEntry.anchorY : fallbackAy;
  const profs = rawEntry.profiles || {};
  const outProfs = {};
  for (const p of ASPECT_PROFILES) {
    const src = profs[p.id] || profs.standard || {};
    const scale = Number.isFinite(src.scale) ? src.scale : 1.0;
    const screenX = Number.isFinite(src.screenX) ? src.screenX : 0.5;
    const screenY = Number.isFinite(src.screenY) ? src.screenY : Number((anchorY * scale).toFixed(4));
    outProfs[p.id] = { scale, screenX, screenY };
  }
  return { anchorX, anchorY, profiles: outProfs };
}

/**
 * Piecewise-linearly interpolates `(scale, screenX, screenY)` across the 4 device aspect-ratio profiles,
 * or returns the exact profile when `exactProfileId` is specified in the editor.
 */
export function resolveProfileParams(entry, W, H, exactProfileId = '') {
  const profs = entry.profiles;
  if (exactProfileId && profs[exactProfileId]) {
    return { ...profs[exactProfileId], activeProfile: exactProfileId };
  }
  const ratio = H / Math.max(1, W);
  const list = ASPECT_PROFILES;
  if (ratio <= list[0].ratio) return { ...profs[list[0].id], activeProfile: list[0].id };
  const last = list[list.length - 1];
  if (ratio >= last.ratio) return { ...profs[last.id], activeProfile: last.id };

  for (let i = 0; i < list.length - 1; i++) {
    const a = list[i];
    const b = list[i + 1];
    if (ratio >= a.ratio && ratio <= b.ratio) {
      const t = (ratio - a.ratio) / Math.max(0.0001, b.ratio - a.ratio);
      const pa = profs[a.id];
      const pb = profs[b.id];
      return {
        scale: pa.scale + (pb.scale - pa.scale) * t,
        screenX: pa.screenX + (pb.screenX - pa.screenX) * t,
        screenY: pa.screenY + (pb.screenY - pa.screenY) * t,
        activeProfile: t < 0.5 ? a.id : b.id,
      };
    }
  }
  return { ...profs.standard, activeProfile: 'standard' };
}

/**
 * Computes the exact CSS pixel box `{ left, top, width, height, targetX, targetY, stageTop, stageSpan, bottomCoverTop }`
 * for a character video inside a mobile viewport `(W, H)`.
 */
export function computeVideoBox({
  entry,
  W,
  H,
  hudBottom = 136,
  videoAspect = 16 / 9,
  exactProfileId = '',
}) {
  const stageTop = Math.round(hudBottom - 2);
  const stageSpan = Math.max(200, H - stageTop);
  const bottomCoverTop = H - 184;

  const params = resolveProfileParams(entry, W, H, exactProfileId);
  const vHeight = Math.max(120, stageSpan * params.scale);
  const vWidth = vHeight * videoAspect;

  const targetX = params.screenX * W;
  const targetY = stageTop + params.screenY * stageSpan;

  const vLeft = targetX - entry.anchorX * vWidth;
  const vTop = targetY - entry.anchorY * vHeight;

  return {
    left: Math.round(vLeft),
    top: Math.round(vTop),
    width: Math.ceil(vWidth),
    height: Math.ceil(vHeight),
    targetX,
    targetY,
    stageTop,
    stageSpan,
    bottomCoverTop,
    params,
  };
}
