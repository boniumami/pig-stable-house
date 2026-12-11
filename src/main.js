// ============================================================
// main.js —— 入口，串联各模块
// 负责：页面初始化、关卡状态、地基状态、小猪状态、按钮事件、
//       拖拽落点接入、测试流程编排
// ============================================================

import {
  BUILD,
  MATERIALS,
  STAGES,
  FOUNDATION,
  HINTS,
  FEEDBACK,
  PIG
} from './config.js';
import { createDragger } from './drag.js';
import { evaluate } from './stability.js';
import { createRenderer } from './render.js';
import { unlockOnFirstInteraction, play as playSound } from './audio.js';

// ---------------- DOM 引用 ----------------
const dom = {
  buildFrame: document.getElementById('buildFrame'),
  buildWrap: document.querySelector('.build-wrap'),
  buildArea: document.getElementById('buildArea'),
  gridLayer: document.getElementById('gridLayer'),
  materialLayer: document.getElementById('materialLayer'),
  diagLayer: document.getElementById('diagLayer'),
  foundation: document.getElementById('foundation'),
  paletteList: document.getElementById('paletteList'),
  hintText: document.getElementById('hintText'),
  stageBadge: document.getElementById('stageBadge'),
  scoreValue: document.getElementById('scoreValue'),
  scoreDetail: document.getElementById('scoreDetail'),
  scienceTip: document.getElementById('scienceTip'),
  pig: document.getElementById('pig'),
  pigCarry: document.getElementById('pigCarry'),
  excavator: document.getElementById('excavator'),
  excavatorPending: document.getElementById('excavatorPending'),
  dragGhost: document.getElementById('dragGhost'),
  testBtn: document.getElementById('testBtn'),
  clearBtn: document.getElementById('clearBtn'),
  nextBtn: document.getElementById('nextBtn'),
  wolf: document.getElementById('wolf')
};

const renderer = createRenderer(dom);

// ---------------- 全局状态 ----------------
const state = {
  stageIndex: 0,
  materials: [],        // { id, type, x, y, width, height }
  idSeq: 0,
  foundationBuilt: false,
  digClicks: 0,
  locked: false,        // 测试动画期间锁拖拽
  currentScale: 1,
  testing: false
};

function currentStage() {
  return STAGES[state.stageIndex];
}

/** 当前地面线（第三关地基完成后抬高） */
function groundY() {
  if (currentStage().hasFoundation && state.foundationBuilt) {
    return BUILD.GROUND_LINE - FOUNDATION.height;
  }
  return BUILD.GROUND_LINE;
}

/** 是否允许拖拽 */
function dragEnabled() {
  if (state.locked) return false;
  const stage = currentStage();
  if (stage.hasFoundation && !state.foundationBuilt) return false;
  return true;
}

// ---------------- 缩放适配 ----------------
function computeScale() {
  const wrap = dom.buildWrap;
  if (!wrap) return 1;
  const rect = wrap.getBoundingClientRect();
  const availW = Math.max(120, rect.width - 32);
  const availH = Math.max(120, rect.height - 40);
  let scale = Math.min(availW / BUILD.W, availH / BUILD.H);
  scale = Math.max(0.4, Math.min(BUILD.MAX_SCALE, scale));
  state.currentScale = scale;
  renderer.applyScale(scale);
  return scale;
}

function getScale() {
  return state.currentScale;
}

// ---------------- 拖拽 ----------------
const dragger = createDragger({
  root: document.body,
  buildAreaEl: dom.buildArea,
  ghost: dom.dragGhost,
  getScale,
  isEnabled: dragEnabled,
  renderGhost: renderer.renderGhost,

  onPickup({ mode }) {
    // 从素材区拿起：小猪跑到素材区旁准备
    if (mode === 'create') {
      renderer.pigGoPalette();
    }
  },

  onDrop(info) {
    const { type, mode, materialId, center, inside } = info;
    if (mode === 'create') {
      handleCreate(type, center, inside);
    } else {
      handleMove(materialId, center, inside);
    }
  },

  onCancel() {
    // 丢在搭建区外，回到待命
    renderer.pigGoIdle();
  }
});

function clampDrop(center, w, h) {
  const gy = groundY();
  let x = center.x - w / 2;
  let y = center.y - h / 2;
  x = Math.max(0, Math.min(BUILD.W - w, x));
  y = Math.max(0, Math.min(gy - h, y));
  return { x: Math.round(x), y: Math.round(y) };
}

function handleCreate(type, center, inside) {
  if (!inside) {
    renderer.pigGoIdle();
    return;
  }
  const def = MATERIALS[type];
  if (!def) return;
  const pos = clampDrop(center, def.width, def.height);
  const material = {
    id: ++state.idSeq,
    type,
    x: pos.x,
    y: pos.y,
    width: def.width,
    height: def.height
  };
  state.materials.push(material);
  renderer.addMaterial(material);

  // 小猪搬运节奏：移动到落点旁 -> 抱住 -> 放下 -> 开心 -> 待命
  const percent = pigPercentFor(material);
  renderer.playCarrySequence(percent, type, () => {});
}

function handleMove(materialId, center, inside) {
  const id = Number(materialId);
  const material = state.materials.find((m) => m.id === id);
  if (!material) return;

  if (inside) {
    const def = MATERIALS[material.type];
    const pos = clampDrop(center, def.width, def.height);
    material.x = pos.x;
    material.y = pos.y;
  }
  // 重新贴地/贴边（即便丢在区外也 clamp 回来，避免误删）
  renderer.moveMaterial(material.id, material.x, material.y);

  const percent = pigPercentFor(material);
  renderer.playCarrySequence(percent, material.type, () => {});
}

/** 把材料中心 X 映射到小猪在地面条的百分比位置 */
function pigPercentFor(material) {
  const cx = material.x + material.width / 2;
  const ratio = Math.max(0, Math.min(1, cx / BUILD.W));
  // 小猪活动范围 15% ~ 58%，避免遮挡右侧大灰狼
  return 15 + ratio * 43;
}

// ---------------- 关卡 ----------------
function setStage(index) {
  if (index < 0 || index >= STAGES.length) return;
  state.stageIndex = index;
  const stage = currentStage();

  // 重置搭建与地基
  resetMaterials();
  state.foundationBuilt = false;
  state.digClicks = 0;
  state.locked = false;
  state.testing = false;

  // 更新素材区
  renderer.renderPalette(stage.available);
  renderer.setStageBadge(stage.badge);

  // 地基 / 挖掘机
  renderer.hideFoundation();
  renderer.clearDiagnostics();
  if (stage.hasFoundation) {
    renderer.showExcavator();
    renderer.setExcavatorProgress(0, FOUNDATION.clicksNeeded);
    renderer.setHint(HINTS.foundationPending);
  } else {
    renderer.hideExcavator();
    renderer.setHint(stage.hint);
  }

  // 分数与科普
  renderer.setScore(null, null);
  renderer.setScoreLevel(null);
  renderer.setScienceTip(stage.science);

  // 关卡按钮高亮
  document.querySelectorAll('.stage-btn').forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.stage) === index);
  });

  // 小猪待命
  renderer.pigGoIdle();
  renderer.setPigState('idle');

  // 重新适配尺寸
  requestAnimationFrame(computeScale);
}

function resetMaterials() {
  state.materials = [];
  state.idSeq = 0;
  renderer.clearMaterials();
}

// ---------------- 地基流程 ----------------
function handleExcavatorClick() {
  const stage = currentStage();
  if (!stage.hasFoundation || state.foundationBuilt) return;

  state.digClicks += 1;
  playSound('dig');
  renderer.excavatorDig();
  renderer.setExcavatorProgress(state.digClicks, FOUNDATION.clicksNeeded);

  if (state.digClicks >= FOUNDATION.clicksNeeded) {
    buildFoundation();
  }
}

function buildFoundation() {
  state.foundationBuilt = true;
  renderer.hideExcavator();
  renderer.showFoundation();
  renderer.setHint(HINTS.foundationDone);
}

// ---------------- 测试流程 ----------------
function runTest() {
  if (state.testing) return;
  const stage = currentStage();

  if (stage.hasFoundation && !state.foundationBuilt) {
    renderer.setHint(HINTS.needFoundation);
    return;
  }
  if (state.materials.length === 0) {
    renderer.setHint(HINTS.empty);
    return;
  }

  state.testing = true;
  state.locked = true;
  renderer.setHint(HINTS.testing);
  playSound('blow');

  const result = evaluate(state.materials, {
    hasFoundation: state.foundationBuilt,
    foundationHeight: FOUNDATION.height
  });

  // 分数与诊断
  renderer.setScore(result.score, result.breakdown);
  renderer.setScoreLevel(result.level);
  renderer.drawDiagnostics(result);

  const fb = FEEDBACK[result.level];

  // 按档位播放动画
  if (result.level === 'stable') {
    playSound('cheer');
    renderer.pigHappy();
    renderer.setHint(fb.text);
  } else if (result.level === 'risky') {
    renderer.shake();
    renderer.setHint(fb.text);
  } else {
    playSound('collapse');
    renderer.collapse(state.materials);
    renderer.setHint(fb.text);
  }

  // 动画结束后解锁（材料保留，可继续调整）
  window.setTimeout(() => {
    state.testing = false;
    state.locked = false;
    if (result.level !== 'stable') {
      renderer.pigGoIdle();
    }
    renderer.setScienceTip(stage.science);
  }, 1500);
}

// ---------------- 清空 ----------------
function clearHouse() {
  resetMaterials();
  renderer.clearDiagnostics();
  renderer.setScore(null, null);
  renderer.setScoreLevel(null);
  renderer.setHint(HINTS.cleared);
  renderer.pigGoIdle();
  // 地基保留
}

// ---------------- 下一关 ----------------
function nextStage() {
  const next = (state.stageIndex + 1) % STAGES.length;
  setStage(next);
  renderer.setHint(HINTS.stageChanged);
  requestAnimationFrame(() => {
    // 一段短暂的欢迎提示后回到关卡提示
    window.setTimeout(() => {
      if (!currentStage().hasFoundation) {
        renderer.setHint(currentStage().hint);
      } else if (!state.foundationBuilt) {
        renderer.setHint(HINTS.foundationPending);
      }
    }, 1200);
  });
}

// ---------------- 事件绑定 ----------------
function bindEvents() {
  dom.testBtn.addEventListener('click', runTest);
  dom.wolf.addEventListener('click', runTest);
  dom.clearBtn.addEventListener('click', clearHouse);
  dom.nextBtn.addEventListener('click', nextStage);
  dom.excavator.addEventListener('click', handleExcavatorClick);

  document.querySelectorAll('.stage-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      setStage(Number(btn.dataset.stage));
    });
  });

  window.addEventListener('resize', computeScale);
  window.addEventListener('orientationchange', () => {
    window.setTimeout(computeScale, 200);
  });

  // 禁止双击缩放（iPad / 触屏）
  let lastTouch = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTouch <= 300) {
      e.preventDefault();
    }
    lastTouch = now;
  }, { passive: false });

  // 双击缩放兜底（桌面 ctrl/普通双击）
  document.addEventListener('dblclick', (e) => e.preventDefault());
}

// ---------------- 初始化 ----------------
function init() {
  renderer.drawGrid();
  unlockOnFirstInteraction();
  bindEvents();
  setStage(0);
  computeScale();
  // 布局稳定后再算一次（字体/图片加载可能影响尺寸）
  requestAnimationFrame(() => {
    computeScale();
    window.setTimeout(computeScale, 250);
  });
}

init();