// ============================================================
// render.js —— 画面渲染、动画、诊断标记、提示文字
// 只负责 DOM 与视觉，不参与游戏规则判定
// ============================================================

import { BUILD, MATERIALS, PIG, TIMINGS, EXCAVATOR, FOUNDATION } from './config.js';

/**
 * 创建渲染器
 * @param {Object} dom 各关键 DOM 元素引用
 */
export function createRenderer(dom) {
  const {
    buildFrame,
    buildArea,
    gridLayer,
    materialLayer,
    diagLayer,
    foundation,
    paletteList,
    hintText,
    stageBadge,
    scoreValue,
    scoreDetail,
    scienceTip,
    pig,
    pigCarry: pigCarryEl,
    excavator,
    excavatorPending,
    dragGhost
  } = dom;

  const materialEls = new Map(); // id -> element
  let shakeTimer = 0;
  let pigTimer = 0;

  // ---------- 网格绘制 ----------
  function drawGrid() {
    gridLayer.innerHTML = '';
    const colW = BUILD.W / BUILD.COLS;
    for (let i = 1; i < BUILD.COLS; i++) {
      const line = document.createElement('div');
      line.className = 'grid-line';
      line.style.left = `${colW * i}px`;
      gridLayer.appendChild(line);
    }
    // 两端淡色提示
    const leftTint = document.createElement('div');
    leftTint.className = 'grid-side grid-side-left';
    leftTint.style.width = `${colW}px`;
    gridLayer.appendChild(leftTint);

    const rightTint = document.createElement('div');
    rightTint.className = 'grid-side grid-side-right';
    rightTint.style.width = `${colW}px`;
    gridLayer.appendChild(rightTint);
  }

  // ---------- 缩放 ----------
  function applyScale(scale) {
    if (!buildArea || !buildFrame) return;
    buildArea.style.transform = `scale(${scale})`;
    buildFrame.style.width = `${BUILD.W * scale}px`;
    buildFrame.style.height = `${BUILD.H * scale}px`;
  }

  // ---------- 素材区 ----------
  function renderPalette(types) {
    paletteList.innerHTML = '';
    types.forEach((type) => {
      const def = MATERIALS[type];
      if (!def) return;
      const item = document.createElement('div');
      item.className = 'palette-item';
      item.setAttribute('data-drag-type', type);
      item.setAttribute('role', 'button');
      item.setAttribute('aria-label', `拖拽${def.name}`);
      item.innerHTML = `
        <span class="palette-thumb" style="--c:${def.color};--d:${def.colorDark}">
          <img src="${def.img}" alt="" draggable="false" onerror="this.style.display='none'" />
        </span>
        <span class="palette-label">${def.name}</span>
        <span class="palette-strength">强度 ${def.strength}</span>
      `;
      paletteList.appendChild(item);
    });
  }

  // ---------- 材料增删改 ----------
  function addMaterial(m) {
    if (materialEls.has(m.id)) {
      moveMaterial(m.id, m.x, m.y, m.width, m.height);
      return materialEls.get(m.id);
    }
    const def = MATERIALS[m.type] || {};
    const el = document.createElement('div');
    el.className = `material material-${m.type}`;
    el.setAttribute('data-drag-type', m.type);
    el.setAttribute('data-material-id', String(m.id));
    el.style.left = `${m.x}px`;
    el.style.top = `${m.y}px`;
    el.style.width = `${m.width}px`;
    el.style.height = `${m.height}px`;
    el.style.setProperty('--c', def.color || '#ccc');
    el.style.setProperty('--d', def.colorDark || '#999');
    el.innerHTML = `
      <img src="${def.img || ''}" alt="" draggable="false" onerror="this.style.display='none'" />
      <span class="material-fallback"></span>
    `;
    el.classList.add('is-appearing');
    materialLayer.appendChild(el);
    materialEls.set(m.id, el);
    requestAnimationFrame(() => el.classList.remove('is-appearing'));
    return el;
  }

  function moveMaterial(id, x, y, width, height) {
    const el = materialEls.get(id);
    if (!el) return;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    if (width != null) el.style.width = `${width}px`;
    if (height != null) el.style.height = `${height}px`;
  }

  function removeMaterial(id) {
    const el = materialEls.get(id);
    if (el && el.parentNode) el.parentNode.removeChild(el);
    materialEls.delete(id);
  }

  function clearMaterials() {
    materialEls.forEach((el) => {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    materialEls.clear();
    materialLayer.classList.remove('is-collapsing', 'is-shaking');
  }

  // ---------- 地基 ----------
  function showFoundation() {
    foundation.classList.remove('is-hidden');
    foundation.style.height = `${FOUNDATION.height}px`;
    foundation.style.bottom = '0';
    foundation.classList.add('is-built');
  }
  function hideFoundation() {
    foundation.classList.add('is-hidden');
    foundation.classList.remove('is-built');
  }

  // ---------- 挖掘机 ----------
  function showExcavator() {
    excavator.classList.remove('is-hidden');
  }
  function hideExcavator() {
    excavator.classList.add('is-hidden');
  }
  function setExcavatorProgress(done, needed) {
    if (!excavatorPending) return;
    excavatorPending.textContent = done < needed ? `${done}/${needed}` : '';
    excavator.classList.toggle('is-ready', done >= needed);
  }
  function excavatorDig() {
    excavator.classList.remove('is-digging');
    // 强制重排以重启动画
    void excavator.offsetWidth;
    excavator.classList.add('is-digging');
    window.setTimeout(() => excavator.classList.remove('is-digging'), EXCAVATOR.swingDuration);
    spawnDirtParticles();
  }
  function spawnDirtParticles() {
    for (let i = 0; i < EXCAVATOR.dirtParticles; i++) {
      const p = document.createElement('span');
      p.className = 'dirt-particle';
      const angle = (Math.PI * (0.2 + Math.random() * 0.6));
      const dist = 30 + Math.random() * 50;
      p.style.setProperty('--dx', `${Math.cos(angle) * dist * (Math.random() > 0.5 ? 1 : -1)}px`);
      p.style.setProperty('--dy', `${-Math.sin(angle) * dist}px`);
      p.style.left = `calc(50% + ${(Math.random() - 0.5) * 60}px)`;
      p.style.bottom = '40px';
      buildArea.appendChild(p);
      window.setTimeout(() => {
        if (p.parentNode) p.parentNode.removeChild(p);
      }, 700);
    }
  }

  // ---------- 诊断标记 ----------
  function clearDiagnostics() {
    diagLayer.innerHTML = '';
  }

  function drawDiagnostics(result) {
    clearDiagnostics();
    if (!result) return;

    // 有效支撑柱：半透明色块
    (result.columns || []).forEach((col) => {
      const block = document.createElement('div');
      block.className = 'diag-column';
      block.style.left = `${col.minX}px`;
      block.style.top = `${col.topY}px`;
      block.style.width = `${col.width}px`;
      block.style.height = `${col.bottomY - col.topY}px`;
      diagLayer.appendChild(block);
    });

    // 重心：醒目圆点 + 标签
    const com = result.centerOfMass;
    if (com) {
      const dot = document.createElement('div');
      dot.className = 'diag-com';
      dot.style.left = `${com.x}px`;
      dot.style.top = `${com.y}px`;
      dot.innerHTML = '<span class="diag-com-label">重心</span>';
      diagLayer.appendChild(dot);
    }
  }

  // ---------- 动画：摇晃 / 倒塌 ----------
  function shake() {
    if (shakeTimer) window.clearTimeout(shakeTimer);
    materialLayer.classList.add('is-shaking');
    shakeTimer = window.setTimeout(() => {
      materialLayer.classList.remove('is-shaking');
      shakeTimer = 0;
    }, TIMINGS.testShakeDuration);
  }

  function collapse(materials) {
    materialLayer.classList.add('is-collapsing');
    materialEls.forEach((el) => {
      const dx = (Math.random() - 0.5) * 90;
      const dy = 40 + Math.random() * 80;
      const rot = (Math.random() - 0.5) * 70;
      el.style.setProperty('--dx', `${dx}px`);
      el.style.setProperty('--dy', `${dy}px`);
      el.style.setProperty('--rot', `${rot}deg`);
      el.classList.add('is-falling');
    });
    window.setTimeout(() => {
      materialEls.forEach((el) => {
        el.classList.remove('is-falling');
        el.style.removeProperty('--dx');
        el.style.removeProperty('--dy');
        el.style.removeProperty('--rot');
      });
      materialLayer.classList.remove('is-collapsing');
    }, TIMINGS.collapseDuration);
  }

  // ---------- 小猪 ----------
  function setPigState(state) {
    pig.classList.remove('is-idle', 'is-running', 'is-carrying', 'is-happy');
    pig.classList.add(`is-${state}`);
  }

  /**
   * 让小猪移动到指定横向百分比位置
   * @param {number} xPercent 相对地面条的百分比
   * @param {number} duration 过渡时长 ms
   */
  function pigTo(xPercent, duration) {
    if (pigTimer) window.clearTimeout(pigTimer);
    pig.style.transition = `left ${duration}ms cubic-bezier(.4,1.4,.5,1)`;
    pig.style.left = `${xPercent}%`;
  }

  function pigCarry(type) {
    if (!type) {
      pigCarryEl.style.display = 'none';
      pigCarryEl.innerHTML = '';
      return;
    }
    const def = MATERIALS[type] || {};
    pigCarryEl.style.display = 'block';
    pigCarryEl.style.setProperty('--c', def.color || '#ccc');
    pigCarryEl.innerHTML = `<span class="pig-carry-block" style="--c:${def.color};--d:${def.colorDark}"></span>`;
  }

  /** 完整搬运节奏：跑过去 -> 抱住 -> 放下 -> 开心 -> 待命 */
  function playCarrySequence(xPercent, type, onDone) {
    setPigState('running');
    pigTo(xPercent, PIG.moveDuration);

    window.setTimeout(() => {
      setPigState('carrying');
      pigCarry(type);
    }, PIG.moveDuration);

    window.setTimeout(() => {
      pigCarry(null);
      setPigState('happy');
    }, PIG.moveDuration + PIG.carryDuration);

    window.setTimeout(() => {
      setPigState('idle');
      if (typeof onDone === 'function') onDone();
    }, PIG.moveDuration + PIG.carryDuration + PIG.happyDuration);
  }

  function pigGoPalette() {
    setPigState('running');
    pigTo(PIG.paletteX, PIG.moveDuration);
  }

  function pigGoIdle() {
    pigTo(PIG.idleX, PIG.moveDuration);
    window.setTimeout(() => setPigState('idle'), PIG.moveDuration);
  }

  function pigHappy() {
    setPigState('happy');
    window.setTimeout(() => setPigState('idle'), PIG.happyDuration);
  }

  // ---------- 鬼影 ----------
  function renderGhost(type) {
    const def = MATERIALS[type];
    if (!def) return;
    dragGhost.style.width = `${def.width}px`;
    dragGhost.style.height = `${def.height}px`;
    dragGhost.style.setProperty('--c', def.color);
    dragGhost.style.setProperty('--d', def.colorDark);
    dragGhost.innerHTML = `
      <img src="${def.img}" alt="" draggable="false" onerror="this.style.display='none'" />
      <span class="ghost-fallback"></span>
    `;
  }

  // ---------- 文字 / 分数 ----------
  function setHint(text) {
    hintText.textContent = text;
    hintText.classList.remove('is-flash');
    void hintText.offsetWidth;
    hintText.classList.add('is-flash');
  }

  function setStageBadge(text) {
    stageBadge.textContent = text || '';
  }

  function setScore(score, breakdown) {
    scoreValue.textContent = score == null ? '--' : String(score);
    if (!breakdown) {
      scoreDetail.textContent = '';
      return;
    }
    const parts = [
      `基础 ${breakdown.base}`,
      `柱宽 +${breakdown.columnWidth}`,
      `层数 +${breakdown.layer}`,
      `重心 +${breakdown.center}`,
      `分布 +${breakdown.spread}`
    ];
    if (breakdown.foundation > 0) parts.push(`地基 +${breakdown.foundation}`);
    if (breakdown.slenderPenalty > 0) parts.push(`细高 -${breakdown.slenderPenalty}`);
    if (breakdown.floatPenalty > 0) parts.push(`悬空 -${breakdown.floatPenalty}`);
    scoreDetail.textContent = parts.join('  ');
  }

  function setScienceTip(text) {
    scienceTip.textContent = `小知识：${text}`;
    scienceTip.classList.remove('is-new');
    void scienceTip.offsetWidth;
    scienceTip.classList.add('is-new');
  }

  function setScoreLevel(level) {
    scoreValue.classList.remove('level-stable', 'level-risky', 'level-collapse');
    if (level) scoreValue.classList.add(`level-${level}`);
  }

  return {
    drawGrid,
    applyScale,
    renderPalette,
    addMaterial,
    moveMaterial,
    removeMaterial,
    clearMaterials,
    showFoundation,
    hideFoundation,
    showExcavator,
    hideExcavator,
    setExcavatorProgress,
    excavatorDig,
    clearDiagnostics,
    drawDiagnostics,
    shake,
    collapse,
    setPigState,
    pigTo,
    pigCarry,
    playCarrySequence,
    pigGoPalette,
    pigGoIdle,
    pigHappy,
    renderGhost,
    setHint,
    setStageBadge,
    setScore,
    setScoreLevel,
    setScienceTip
  };
}