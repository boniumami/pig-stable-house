// ============================================================
// audio.js —— 音效管理
// 1) 遵守 Safari 音频策略：首次用户触摸/点击时解锁 AudioContext
// 2) 音频文件不存在时静默跳过，不抛 JS 报错
// ============================================================

import { AUDIO } from './config.js';

let audioCtx = null;
let unlocked = false;
const bufferCache = new Map(); // 路径 -> Promise<AudioBuffer | null>

/**
 * 在首次用户交互时解锁音频（iOS/Safari 必须由用户手势触发）。
 * 使用一次 event 监听，支持 touchstart / pointerdown / click 兜底。
 */
export function unlockOnFirstInteraction() {
  const handler = () => {
    unlockAudio();
    window.removeEventListener('pointerdown', handler, true);
    window.removeEventListener('touchstart', handler, true);
    window.removeEventListener('click', handler, true);
  };
  window.addEventListener('pointerdown', handler, true);
  window.addEventListener('touchstart', handler, { capture: true, passive: true });
  window.addEventListener('click', handler, true);
}

function getCtx() {
  if (audioCtx) return audioCtx;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  try {
    audioCtx = new Ctx();
  } catch (err) {
    audioCtx = null;
  }
  return audioCtx;
}

/** 解锁音频上下文：创建一个静音 buffer 播放一瞬间 */
function unlockAudio() {
  const ctx = getCtx();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch (err) {
    /* 静默 */
  }
  unlocked = true;
}

/** 异步加载并缓存音频 buffer，失败返回 null（静默） */
function loadBuffer(url) {
  const ctx = getCtx();
  if (!ctx) return Promise.resolve(null);
  if (bufferCache.has(url)) return bufferCache.get(url);

  const promise = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error('audio not found');
      return res.arrayBuffer();
    })
    .then((data) => new Promise((resolve) => {
      // Safari 的回调版 decodeAudioData
      const ret = ctx.decodeAudioData(data, (buf) => resolve(buf), () => resolve(null));
      if (ret && typeof ret.then === 'function') {
        ret.then(resolve).catch(() => resolve(null));
      }
    }))
    .catch(() => null);

  bufferCache.set(url, promise);
  return promise;
}

/**
 * 播放音效
 * @param {string} name - 'blow' | 'cheer' | 'collapse' | 'dig'
 */
export function play(name) {
  const url = AUDIO[name];
  if (!url) return;
  const ctx = getCtx();

  // 如果没有 AudioContext 或还没解锁，尝试用 HTMLAudio 兜底（首次交互后浏览器允许）
  if (!ctx) {
    fallbackPlay(url);
    return;
  }
  if (!unlocked) {
    // 用户尚未交互过，不主动播放
    return;
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  loadBuffer(url).then((buffer) => {
    if (!buffer) {
      fallbackPlay(url);
      return;
    }
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = AUDIO.volume;
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start(0);
    } catch (err) {
      /* 静默 */
    }
  });
}

/** HTMLAudio 兜底：文件不存在时静默 */
function fallbackPlay(url) {
  try {
    const el = new Audio(url);
    el.volume = AUDIO.volume;
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {});
    }
    el.addEventListener('error', () => {}, { once: true });
  } catch (err) {
    /* 静默 */
  }
}