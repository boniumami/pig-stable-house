// ============================================================
// drag.js —— 只负责拖拽逻辑
// 统一使用 Pointer Events 同时支持桌面鼠标与 iPad 触屏
// 1) 触屏时阻止页面滚动（touch-action:none + 非被动 touchmove preventDefault）
// 2) setPointerCapture 保证手指移出元素仍能跟随
// 3) 拖拽鬼影固定定位层跟随手指，不阻塞主线程
// 4) 落点换算回搭建区逻辑坐标
// ============================================================

/**
 * 创建拖拽控制器
 * @param {Object} opts
 *   - root: 委托 pointerdown 的根元素（一般是 document.body）
 *   - buildAreaEl: 搭建区元素（用于换算落点）
 *   - ghost: 拖拽鬼影元素（fixed 层）
 *   - getScale: () => number 当前搭建区缩放比
 *   - isEnabled: () => boolean 是否允许拖拽
 *   - renderGhost: (type) => void 填充鬼影外观
 *   - onPickup: ({ type, mode, materialId }) => void 拿起时回调
 *   - onDrop: ({ type, mode, materialId, center, inside }) => void 松手回调
 *   - onCancel: ({ type, mode, materialId }) => void 取消回调
 * @returns {Object} { destroy, isDragging }
 */
export function createDragger(opts) {
  const {
    root,
    buildAreaEl,
    ghost,
    getScale,
    isEnabled,
    renderGhost,
    onPickup,
    onDrop,
    onCancel
  } = opts;

  let active = null; // 当前拖拽会话
  let rafId = 0;
  let pendingPos = null;

  // ---------- 阻止拖拽期间的页面滚动（关键 iPad 适配） ----------
  function onTouchMoveBlock(e) {
    if (active && e.cancelable) {
      e.preventDefault();
    }
  }
  document.addEventListener('touchmove', onTouchMoveBlock, { passive: false });

  // 阻止长按弹出菜单 / 拖拽图片
  function onContextMenu(e) {
    if (active) e.preventDefault();
  }
  document.addEventListener('contextmenu', onContextMenu);

  function onPointerDown(e) {
    if (active) return;
    if (!isEnabled()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const target = e.target.closest('[data-drag-type]');
    if (!target) return;
    if (!root.contains(target)) return;

    const type = target.getAttribute('data-drag-type');
    const materialId = target.getAttribute('data-material-id');
    const mode = materialId ? 'move' : 'create';

    e.preventDefault();

    active = {
      pointerId: e.pointerId,
      type,
      mode,
      materialId,
      startX: e.clientX,
      startY: e.clientY
    };

    try {
      target.setPointerCapture(e.pointerId);
    } catch (err) {
      /* 忽略 */
    }
    target.addEventListener('pointermove', onPointerMove);
    target.addEventListener('pointerup', onPointerUp);
    target.addEventListener('pointercancel', onPointerUp);

    if (typeof renderGhost === 'function') renderGhost(type);
    ghost.classList.add('is-visible');
    positionGhost(e.clientX, e.clientY);

    if (typeof onPickup === 'function') {
      onPickup({ type, mode, materialId });
    }
  }

  function positionGhost(clientX, clientY) {
    ghost.style.transform = `translate(${clientX}px, ${clientY}px) translate(-50%, -50%)`;
  }

  function onPointerMove(e) {
    if (!active || e.pointerId !== active.pointerId) return;
    if (e.cancelable) e.preventDefault();
    pendingPos = { x: e.clientX, y: e.clientY };
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (pendingPos) positionGhost(pendingPos.x, pendingPos.y);
    });
  }

  function onPointerUp(e) {
    if (!active || e.pointerId !== active.pointerId) return;
    const finished = active;
    const target = e.currentTarget;

    target.removeEventListener('pointermove', onPointerMove);
    target.removeEventListener('pointerup', onPointerUp);
    target.removeEventListener('pointercancel', onPointerUp);
    try {
      target.releasePointerCapture(e.pointerId);
    } catch (err) {
      /* 忽略 */
    }

    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    ghost.classList.remove('is-visible');
    active = null;

    const rect = buildAreaEl.getBoundingClientRect();
    const scale = getScale() || 1;
    const inside =
      e.clientX >= rect.left && e.clientX <= rect.right &&
      e.clientY >= rect.top && e.clientY <= rect.bottom;

    const center = {
      x: (e.clientX - rect.left) / scale,
      y: (e.clientY - rect.top) / scale
    };

    if (finished.mode === 'create' && !inside) {
      if (typeof onCancel === 'function') onCancel(finished);
      return;
    }

    if (typeof onDrop === 'function') {
      onDrop({
        type: finished.type,
        mode: finished.mode,
        materialId: finished.materialId,
        center,
        inside
      });
    }
  }

  root.addEventListener('pointerdown', onPointerDown);

  function onDragStartPrevent(e) {
    if (e.target && e.target.tagName === 'IMG') e.preventDefault();
  }
  document.addEventListener('dragstart', onDragStartPrevent);

  return {
    isDragging: () => active !== null,
    destroy() {
      root.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('touchmove', onTouchMoveBlock);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('dragstart', onDragStartPrevent);
    }
  };
}