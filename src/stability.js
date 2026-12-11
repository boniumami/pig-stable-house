// ============================================================
// stability.js —— 纯计算模块（无 DOM 依赖）
// 负责：列划分、连续支撑柱识别、有效托举、重心、支撑分布、
//       地基加分、细高风险、悬空扣分、总分，并输出诊断信息
// ============================================================

import { BUILD, MATERIALS, STABILITY, SCORE, FOUNDATION } from './config.js';

/**
 * 计算材料所在列索引（0 ~ COLS-1）
 * @param {number} centerX 逻辑像素中心 X
 */
export function columnOf(centerX) {
  const colW = BUILD.W / BUILD.COLS;
  let idx = Math.floor(centerX / colW);
  if (idx < 0) idx = 0;
  if (idx > BUILD.COLS - 1) idx = BUILD.COLS - 1;
  return idx;
}

/**
 * 主评估函数
 * @param {Array} materials 材料数组。
 *   每项需含：{ type, x, y, width, height, area, strength }
 *   x/y 为左上角逻辑像素坐标。
 * @param {Object} opts
 *   - hasFoundation: boolean 第三关且地基已完成
 *   - foundationHeight: number 地基厚度（逻辑像素）
 * @returns {Object} { score, level, breakdown, columns, floats, centerOfMass }
 */
export function evaluate(materials, opts = {}) {
  const hasFoundation = !!opts.hasFoundation;
  const foundationHeight = opts.foundationHeight || 0;
  // 第三关地面线抬高（地基顶面）
  const groundY = BUILD.GROUND_LINE - (hasFoundation ? foundationHeight : 0);

  const list = (materials || []).map((m, i) => {
    const centerX = m.x + m.width / 2;
    const bottomY = m.y + m.height;
    const centerY = m.y + m.height / 2;
    const area = m.width * m.height;
    const strength = (MATERIALS[m.type] && MATERIALS[m.type].strength) || 1;
    return {
      id: m.id != null ? m.id : i,
      type: m.type,
      x: m.x,
      y: m.y,
      width: m.width,
      height: m.height,
      centerX,
      centerY,
      bottomY,
      area,
      strength,
      col: columnOf(centerX),
      grounded: false,
      supported: false,
      supportParents: [],
      onFoundation: false
    };
  });

  const byId = new Map();
  list.forEach((m) => byId.set(m.id, m));

  // ---------- 1. 落地判定 ----------
  list.forEach((m) => {
    if (m.bottomY >= groundY - STABILITY.groundTolerance) {
      m.grounded = true;
      m.supported = true;
      if (hasFoundation) m.onFoundation = true;
    }
  });

  if (list.length === 0) {
    return emptyResult();
  }

  // ---------- 2. 有效托举判定 ----------
  // 上层材料（upper）压在下层材料（lower）的顶面上才算有效托举。
  // 注意：屏幕坐标 Y 向下增大，所以「下方材料」的 centerY 更大。
  list.forEach((upper) => {
    const parents = list.filter((lower) => {
      if (lower.id === upper.id) return false;
      // 下层必须在下方（中心更低，Y 更大）
      if (lower.centerY <= upper.centerY) return false;
      // 上层底面需接近下层顶面：允许略微悬浮（容差），但穿插不能过深
      const topFace = lower.y; // 下层顶面
      if (upper.bottomY < topFace - STABILITY.groundTolerance) return false; // 悬浮过高
      if (upper.bottomY > topFace + lower.height * 0.6) return false;        // 插入过深，视为并排
      // 水平重叠足够
      const overlapW = horizontalOverlap(upper, lower);
      if (overlapW <= 0) return false;
      const narrower = Math.min(upper.width, lower.width);
      const overlapArea = overlapW * Math.min(upper.height, lower.height);
      const smallerArea = Math.min(upper.area, lower.area);
      const widthOk = overlapW >= narrower * STABILITY.supportWidthRatio;
      const areaOk = overlapArea >= smallerArea * STABILITY.supportAreaRatio;
      return widthOk && areaOk;
    });
    upper.supportParents = parents.map((p) => p.id);
  });

  // ---------- 3. 迭代传播「被支撑」状态 ----------
  let changed = true;
  let guard = 0;
  while (changed && guard < 100) {
    changed = false;
    guard += 1;
    list.forEach((m) => {
      if (m.supported) return;
      const supportedByParent = m.supportParents.some((pid) => {
        const p = byId.get(pid);
        return p && p.supported;
      });
      if (supportedByParent) {
        m.supported = true;
        changed = true;
      }
    });
  }

  // ---------- 4. 识别连续支撑柱（并查集合并有支撑关系的材料） ----------
  const parentMap = new Map();
  function find(a) {
    while (parentMap.get(a) !== a) {
      parentMap.set(a, parentMap.get(parentMap.get(a)));
      a = parentMap.get(a);
    }
    return a;
  }
  function union(a, b) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parentMap.set(ra, rb);
  }

  list.forEach((m) => parentMap.set(m.id, m.id));
  list.forEach((m) => {
    if (!m.supported) return;
    m.supportParents.forEach((pid) => {
      const p = byId.get(pid);
      if (p && p.supported) union(m.id, pid);
    });
  });

  const groups = new Map();
  list.forEach((m) => {
    if (!m.supported) return;
    const root = find(m.id);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(m);
  });

  const columns = [];
  groups.forEach((members) => {
    const hasGrounded = members.some((m) => m.grounded);
    if (!hasGrounded) return;

    const minX = Math.min(...members.map((m) => m.x));
    const maxX = Math.max(...members.map((m) => m.x + m.width));
    const width = maxX - minX;
    const topY = Math.min(...members.map((m) => m.y));
    const height = groundY - topY;
    const layers = countLayers(members);
    const colsSet = new Set(members.map((m) => m.col));
    const onFoundation = hasFoundation && members.some((m) => m.onFoundation);
    const avgStrength =
      members.reduce((s, m) => s + m.strength, 0) / members.length;

    columns.push({
      members: members.map((m) => m.id),
      minX,
      maxX,
      width,
      topY,
      bottomY: groundY,
      height,
      layers,
      cols: Array.from(colsSet),
      col: mostCommonCol(members),
      onFoundation,
      avgStrength
    });
  });

  // ---------- 5. 重心计算（强度 × 面积 加权） ----------
  let sumW = 0;
  let sumX = 0;
  let sumY = 0;
  list.forEach((m) => {
    const w = m.strength * (m.area / 1000);
    sumW += w;
    sumX += m.centerX * w;
    sumY += m.centerY * w;
  });
  const com = sumW > 0
    ? { x: sumX / sumW, y: sumY / sumW }
    : { x: BUILD.W / 2, y: groundY };
  const comHeightRatio = clamp01(1 - com.y / BUILD.H);

  // ---------- 6. 悬空块列表 ----------
  const floats = list.filter((m) => !m.supported);

  // ---------- 7. 评分 ----------
  const breakdown = {
    base: 0,
    columnWidth: 0,
    layer: 0,
    center: 0,
    spread: 0,
    foundation: 0,
    slenderPenalty: 0,
    floatPenalty: 0
  };

  const columnMemberIds = new Set();
  columns.forEach((c) => c.members.forEach((id) => columnMemberIds.add(id)));
  list.forEach((m) => {
    if (m.supported && columnMemberIds.has(m.id)) {
      breakdown.base += m.strength;
    }
  });

  let layerTotal = 0;
  let foundationBonus = 0;
  columns.forEach((c) => {
    const baseW = 88;
    const extra = Math.max(0, c.width - baseW);
    const wBonus = Math.min(
      SCORE.columnWidthMaxPerColumn,
      Math.floor(extra / SCORE.columnWidthStep) * SCORE.columnWidthPerStep
    );
    breakdown.columnWidth += wBonus;

    const strengthFactor = Math.min(1, c.avgStrength / 6);
    layerTotal += c.layers * SCORE.layerBonusPerLayer * strengthFactor;

    if (c.onFoundation) {
      foundationBonus += FOUNDATION.bonusPerColumn;
    }

    const slender = c.height / Math.max(c.width, 1);
    if (slender > STABILITY.slenderRatio) {
      const over = slender - STABILITY.slenderRatio;
      breakdown.slenderPenalty += Math.min(STABILITY.slenderMaxPenalty, over * 10);
    }
  });
  breakdown.layer = Math.min(SCORE.layerBonusMax, Math.round(layerTotal));
  breakdown.foundation = Math.min(FOUNDATION.maxBonus, foundationBonus);
  breakdown.slenderPenalty = Math.round(breakdown.slenderPenalty);

  const groundSupportCount = list.filter((m) => m.grounded).length;
  const lowCenter = 1 - comHeightRatio;
  breakdown.center = Math.round(
    SCORE.centerLowMax *
    clamp01(lowCenter * 0.7 + Math.min(groundSupportCount, 6) / 6 * 0.3)
  );

  const usedCols = new Set();
  columns.forEach((c) => c.cols.forEach((col) => usedCols.add(col)));
  const colCount = usedCols.size;
  if (colCount > 0) {
    const spreadRatio = colCount / BUILD.COLS;
    breakdown.spread = Math.round(SCORE.spreadMax * spreadRatio);
    const hasLeft = usedCols.has(0);
    const hasRight = usedCols.has(BUILD.COLS - 1);
    if (hasLeft && hasRight) {
      breakdown.spread += SCORE.sideBonus;
    } else if (hasLeft || hasRight) {
      breakdown.spread += Math.round(SCORE.sideBonus / 2);
    }
    if (colCount === 1) {
      breakdown.spread -= SCORE.clusteredPenalty;
    }
    breakdown.spread = Math.max(0, breakdown.spread);
  }

  floats.forEach((m) => {
    const penalty = clamp(
      m.area * STABILITY.floatPenaltyPerArea,
      STABILITY.floatPenaltyMin,
      STABILITY.floatPenaltyMax
    );
    breakdown.floatPenalty += penalty;
  });
  breakdown.floatPenalty = Math.round(breakdown.floatPenalty);

  const rawScore =
    breakdown.base +
    breakdown.columnWidth +
    breakdown.layer +
    breakdown.center +
    breakdown.spread +
    breakdown.foundation -
    breakdown.slenderPenalty -
    breakdown.floatPenalty;

  const score = Math.max(0, Math.min(SCORE.maxScore, Math.round(rawScore)));

  let level;
  if (score >= SCORE.stableThreshold) level = 'stable';
  else if (score >= SCORE.riskyThreshold) level = 'risky';
  else level = 'collapse';

  return {
    score,
    level,
    breakdown,
    columns,
    floats,
    centerOfMass: { x: Math.round(com.x), y: Math.round(com.y) },
    groundedCount: groundSupportCount,
    materialCount: list.length
  };
}

function emptyResult() {
  return {
    score: 0,
    level: 'collapse',
    breakdown: {
      base: 0, columnWidth: 0, layer: 0, center: 0,
      spread: 0, foundation: 0, slenderPenalty: 0, floatPenalty: 0
    },
    columns: [],
    floats: [],
    centerOfMass: { x: BUILD.W / 2, y: BUILD.H },
    groundedCount: 0,
    materialCount: 0
  };
}

function horizontalOverlap(a, b) {
  const left = Math.max(a.x, b.x);
  const right = Math.min(a.x + a.width, b.x + b.width);
  return Math.max(0, right - left);
}

function countLayers(members) {
  const ys = members.map((m) => Math.round(m.centerY / 40));
  return new Set(ys).size;
}

function mostCommonCol(members) {
  const counts = new Map();
  members.forEach((m) => counts.set(m.col, (counts.get(m.col) || 0) + 1));
  let best = 0;
  let bestCount = -1;
  counts.forEach((cnt, col) => {
    if (cnt > bestCount) {
      bestCount = cnt;
      best = col;
    }
  });
  return best;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function clamp01(v) {
  return clamp(v, 0, 1);
}