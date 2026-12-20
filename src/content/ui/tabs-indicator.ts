/**
 * Category tab indicator: measurement and FLIP transition between the non-sticky underline and the sticky liquid-glass capsule (shared by the category bars on home / space / dynamics pages).
 * The sticky state supports press-and-hold or horizontal-drag water-drop convex-lens follow selection; animates with GPU transforms only and never touches font-size, avoiding per-frame re-rasterization of CJK glyphs.
 */
import { uiReducedMotion } from '../motion';
import { attachTravelLens, type LensRect } from './travel-lens';

export interface TabsIndicator {
  sync(animate?: boolean): void;
  dispose(): void;
}

const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const flipAnims = new WeakMap<Element, Animation>();

function runFlip(el: HTMLElement, keyframes: Keyframe[], duration: number, origin?: string): void {
  flipAnims.get(el)?.cancel();
  if (origin) el.style.transformOrigin = origin;
  if (typeof el.animate !== 'function') return;
  const anim = el.animate(keyframes, { duration, easing: EASE_OUT });
  flipAnims.set(el, anim);
  const clear = () => {
    if (flipAnims.get(el) !== anim) return;
    flipAnims.delete(el);
    if (origin) el.style.transformOrigin = '';
  };
  anim.onfinish = clear;
  anim.oncancel = clear;
}

/**
 * 分类标签指示器（非吸顶下划线 ↔ 吸顶液态玻璃滑块胶囊）：
 * - 直接写 .tabs-ind 的 transform / width / height，不在父容器 .tabs 上写 CSS 变量，避免子元素整棵重算样式；
 * - 使用 offsetLeft / offsetTop / offsetWidth / offsetHeight 量取布局位置，不受 FLIP transform 干扰；
 * - 首次定位静默落位，下一帧再开启过渡，避免首屏从 (0, 0) 飞入。
 */
export function attachTabsIndicator(tabs: HTMLElement): TabsIndicator {
  const ind = document.createElement('span');
  ind.className = 'tabs-ind';
  ind.setAttribute('aria-hidden', 'true');
  tabs.prepend(ind);

  let disposed = false;
  let raf = 0;
  let armRaf = 0;
  let ready = false;
  let lastKey = '';
  let lastBarWidth: number | undefined;
  let wasStuck = false;
  let lastStuckRect: LensRect | null = null;
  let releaseTargetTab: HTMLElement | null = null;

  const getTabItems = () => [...tabs.querySelectorAll<HTMLElement>(':scope > .tab')];
  const rectOf = (el: HTMLElement): LensRect => ({
    x: el.offsetLeft,
    y: el.offsetTop,
    w: el.offsetWidth,
    h: el.offsetHeight,
  });

  const lens = attachTravelLens({
    host: tabs,
    persistentSelection: true,
    getItems: getTabItems,
    getStaticIndicator: () => ind,
    isEnabled: () => !!tabs.closest('.bar.stuck'),
    getHighlightColor: () => {
      const sel = tabs.querySelector<HTMLElement>(':scope > .tab[aria-selected="true"]');
      return getComputedStyle(sel ?? tabs).color;
    },
  });

  const measure = (animate: boolean) => {
    if (disposed) return;
    const active = tabs.querySelector<HTMLElement>(':scope > .tab[aria-selected="true"]');
    if (!active) {
      lastKey = '';
      lastStuckRect = null;
      wasStuck = false;
      lens.cancel();
      ind.style.opacity = '0';
      return;
    }
    const w = active.offsetWidth;
    const hVal = active.offsetHeight;
    if (w <= 0 || hVal <= 0) return;
    const bar = tabs.closest<HTMLElement>('.bar');
    const stuck = !!bar?.classList.contains('stuck');
    // A sticky change can win the race with ResizeObserver. Never animate from the old row's coordinates.
    const barWidth = bar?.offsetWidth;
    if (barWidth !== lastBarWidth) animate = false;
    lastBarWidth = barWidth;
    const x = active.offsetLeft;
    const y = stuck ? active.offsetTop : active.offsetTop + hVal - 2;
    const ih = stuck ? hVal : 2;
    const key = `${x}:${y}:${w}:${ih}`;
    if (ready && key === lastKey) return;
    lastKey = key;

    const curRect: LensRect = { x, y, w, h: ih };
    let usedLens = false;
    if (stuck) {
      if (releaseTargetTab && active === releaseTargetTab && lens.isActive()) {
        // 拖拽松手触发的选中切换：透镜已在收拢中，仅静默对齐底层静态滑块
        usedLens = true;
      } else if (animate && wasStuck && lastStuckRect && (Math.abs(lastStuckRect.x - x) > 0.5 || Math.abs(lastStuckRect.w - w) > 0.5)) {
        usedLens = lens.travelTo(curRect, lastStuckRect);
      } else {
        if (!animate || !wasStuck) lens.cancel();
        lens.anchor(curRect);
      }
      lastStuckRect = curRect;
    } else {
      lastStuckRect = null;
      lens.cancel();
    }
    wasStuck = stuck;

    if (!animate || !ready || uiReducedMotion() || usedLens) {
      delete tabs.dataset.indAnim;
    }
    ind.style.opacity = '';
    ind.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    ind.style.width = `${w}px`;
    ind.style.height = `${ih}px`;

    if (!ready) {
      ready = true;
      tabs.dataset.ind = 'ready';
    }
    if (!uiReducedMotion() && tabs.dataset.indAnim !== 'on') {
      cancelAnimationFrame(armRaf);
      armRaf = requestAnimationFrame(() => {
        armRaf = 0;
        if (!disposed && !uiReducedMotion()) tabs.dataset.indAnim = 'on';
      });
    }
  };

  // 吸顶分类栏按住（>= 100ms）或水平拖拽（> 6px）切换：原地鼓起水滴凸透镜并跟手折射，松手吸附最近 Tab
  let ptrId: number | null = null;
  let startClientX = 0;
  let holdTimer = 0;
  let holding = false;
  let suppressClick = false;
  let programmaticClick = false;

  function dragPosition(clientX: number) {
    const rect = tabs.getBoundingClientRect();
    if (!rect.width) return null;
    const localX = (clientX - rect.left) * tabs.offsetWidth / rect.width - tabs.clientLeft;
    let nearest: HTMLElement | null = null;
    let min = Infinity, max = -Infinity, distance = Infinity;
    for (const item of getTabItems()) {
      const width = item.offsetWidth;
      if (!width) continue;
      const center = item.offsetLeft + width / 2 - tabs.scrollLeft;
      min = Math.min(min, center);
      max = Math.max(max, center);
      if (Math.abs(center - localX) < distance) {
        distance = Math.abs(center - localX);
        nearest = item;
      }
    }
    return nearest && { nearest, center: Math.max(min, Math.min(max, localX)) };
  }

  const enterHold = (clientX: number) => {
    if (holding || disposed || !lens.canRun()) return;
    // Even a deliberate click can last past the hold threshold. Lift the
    // existing selection and travel to the pointer, just as a quick click does.
    const selected = tabs.querySelector<HTMLElement>(':scope > .tab[aria-selected="true"]');
    if (!selected || !lens.beginHold(rectOf(selected))) return;
    holding = true;
    updateDrag(clientX);
    if (ptrId !== null) {
      try { tabs.setPointerCapture?.(ptrId); } catch { /* ignore capture failure */ }
    }
  };

  const updateDrag = (clientX: number) => {
    const position = dragPosition(clientX);
    if (!position) return;
    const { nearest, center } = position;
    lens.dragTo(center, nearest.offsetWidth, nearest.offsetTop, nearest.offsetHeight);
  };

  const onPointerDown = (e: PointerEvent) => {
    if (disposed || e.button !== 0 || !e.isPrimary || !lens.canRun()) return;
    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('.tab');
    if (!target || target.parentElement !== tabs) return;
    clearTimeout(holdTimer);
    ptrId = e.pointerId;
    startClientX = e.clientX;
    holding = false;
    holdTimer = window.setTimeout(() => {
      holdTimer = 0;
      if (ptrId === e.pointerId && !holding) {
        enterHold(startClientX);
      }
    }, 100);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (ptrId === null || e.pointerId !== ptrId) return;
    if (!holding) {
      if (Math.abs(e.clientX - startClientX) > 6) {
        clearTimeout(holdTimer);
        holdTimer = 0;
        enterHold(e.clientX);
      }
      return;
    }
    updateDrag(e.clientX);
  };

  const finishHold = (e: PointerEvent, commit: boolean) => {
    if (ptrId === null || e.pointerId !== ptrId) return;
    clearTimeout(holdTimer);
    holdTimer = 0;
    const wasHolding = holding;
    ptrId = null;
    holding = false;
    if (!wasHolding) return;

    const targetTab = (commit ? dragPosition(e.clientX)?.nearest : null)
      ?? tabs.querySelector<HTMLElement>(':scope > .tab[aria-selected="true"]');
    if (!targetTab) {
      lens.cancel();
      return;
    }

    suppressClick = true;
    window.setTimeout(() => { suppressClick = false; }, 0);

    const rect = rectOf(targetTab);
    releaseTargetTab = targetTab;
    lens.endHold(rect);
    if (commit && targetTab.getAttribute('aria-selected') !== 'true') {
      programmaticClick = true;
      try { targetTab.click(); } finally { programmaticClick = false; }
    }
    window.setTimeout(() => {
      if (releaseTargetTab === targetTab) releaseTargetTab = null;
    }, 0);
  };

  const onPointerUp = (e: PointerEvent) => finishHold(e, true);
  const onPointerCancel = (e: PointerEvent) => finishHold(e, false);
  const onCaptureClick = (e: MouseEvent) => {
    if (!suppressClick || programmaticClick) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    suppressClick = false;
  };

  const hasEvents = typeof tabs.addEventListener === 'function';
  if (hasEvents) {
    tabs.addEventListener('pointerdown', onPointerDown);
    tabs.addEventListener('pointermove', onPointerMove);
    tabs.addEventListener('pointerup', onPointerUp);
    tabs.addEventListener('pointercancel', onPointerCancel);
    tabs.addEventListener('click', onCaptureClick, true);
  }

  const sync = (animate = true) => {
    if (disposed) return;
    cancelAnimationFrame(raf);
    if (animate) {
      measure(true);
      return;
    }
    raf = requestAnimationFrame(() => {
      raf = 0;
      measure(false);
    });
  };

  const mo = new MutationObserver(() => measure(true));
  mo.observe(tabs, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected'] });

  const ro = new ResizeObserver(() => sync(false));
  ro.observe(tabs);
  document.fonts?.ready.then(() => { if (!disposed) sync(false); });

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    clearTimeout(holdTimer);
    cancelAnimationFrame(raf);
    cancelAnimationFrame(armRaf);
    if (hasEvents) {
      tabs.removeEventListener('pointerdown', onPointerDown);
      tabs.removeEventListener('pointermove', onPointerMove);
      tabs.removeEventListener('pointerup', onPointerUp);
      tabs.removeEventListener('pointercancel', onPointerCancel);
      tabs.removeEventListener('click', onCaptureClick, true);
    }
    lens.dispose();
    mo.disconnect();
    ro.disconnect();
    ind.remove();
    tabs.querySelector(':scope > .tabs-ghost')?.remove();
    delete tabs.dataset.ind;
    delete tabs.dataset.indAnim;
    delete tabs.dataset.lensActive;
  };
  document.addEventListener('margin:page-dispose', dispose, { once: true });
  sync(false);
  return { sync, dispose };
}

function tabMetrics(el: HTMLElement) {
  const rect = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const pl = parseFloat(cs.paddingLeft) || 0;
  const pr = parseFloat(cs.paddingRight) || 0;
  const pt = parseFloat(cs.paddingTop) || 0;
  const pb = parseFloat(cs.paddingBottom) || 0;
  const sx = el.offsetWidth > 0 ? rect.width / el.offsetWidth : 1;
  const sy = el.offsetHeight > 0 ? rect.height / el.offsetHeight : 1;
  const fs = parseFloat(cs.fontSize) || 16;
  return {
    rect,
    fs,
    visualFs: fs * sx,
    cx: rect.left + rect.width / 2 + ((pl - pr) / 2) * sx,
    cy: rect.top + rect.height / 2 + ((pt - pb) / 2) * sy,
    originX: el.offsetWidth / 2 + (pl - pr) / 2,
    originY: el.offsetHeight / 2 + (pt - pb) / 2,
  };
}

/**
 * 分类栏 非吸顶（编辑部大字 + 下划线）↔ 吸顶（液态玻璃浮窗胶囊）平滑 FLIP 过渡：
 * - 先在当前视觉态读 First（按真实文字中心对齐，兼容 padding 变化与中途反向打断）；
 * - 同步切换 .stuck 后读 Last，用纯 GPU transform（WAAPI）驱动胶囊壳、各标签文字与右侧操作区平滑过渡，
 *   不直接动画 font-size，避免中文字形逐帧重栅格化抖动。
 */
export function setBarStuck(bar: HTMLElement, stuck: boolean, indicator?: TabsIndicator): void {
  if (bar.classList.contains('stuck') === stuck) return;
  const app = bar.closest('.app');
  const still = uiReducedMotion() || !!app?.matches('.margin-reduce, .margin-ui-still');
  if (still) {
    bar.classList.toggle('stuck', stuck);
    indicator?.sync(false);
    return;
  }

  const tabs = bar.querySelector<HTMLElement>('.tabs');
  const tabEls = tabs ? [...tabs.querySelectorAll<HTMLElement>(':scope > .tab')] : [];
  const acts = bar.querySelector<HTMLElement>('.bar-acts, .sp-tools');
  const eyebrow = bar.querySelector<HTMLElement>('.eyebrow');

  const firstTabs = tabs?.getBoundingClientRect();
  const firstTabsCss = tabs && !stuck ? getComputedStyle(tabs) : null;
  const firstTabsBg = firstTabsCss?.backgroundColor ?? '';
  const firstTabsShadow = firstTabsCss?.boxShadow ?? '';
  const firstTabBoxes = tabEls.map((el) => ({ el, m: tabMetrics(el) }));
  const firstActs = acts?.getBoundingClientRect();

  // 先取消旧动画（已在取消前读到当前视觉位置），再切目标类
  if (tabs) {
    flipAnims.get(tabs)?.cancel();
    tabs.querySelector(':scope > .tabs-ghost')?.remove();
  }
  for (const t of tabEls) flipAnims.get(t)?.cancel();
  if (acts) flipAnims.get(acts)?.cancel();
  if (eyebrow) flipAnims.get(eyebrow)?.cancel();

  bar.classList.toggle('stuck', stuck);

  const lastTabs = tabs?.getBoundingClientRect();
  const zoom = tabs?.offsetWidth && lastTabs?.width ? lastTabs.width / tabs.offsetWidth : 1;
  const lastTabBoxes = tabs && firstTabs && lastTabs && lastTabs.width > 0 && lastTabs.height > 0
    ? firstTabBoxes.map((item) => ({ item, last: tabMetrics(item.el) }))
    : [];
  const lastActs = acts?.getBoundingClientRect();

  indicator?.sync(true);

  if (tabs && firstTabs && lastTabs && lastTabs.width > 0 && lastTabs.height > 0) {
    const dy = firstTabs.top - lastTabs.top;
    const dx = firstTabs.left - lastTabs.left;
    const clampedDy = Math.max(-48, Math.min(48, dy));
    if (Math.abs(dx) > 0.5 || Math.abs(clampedDy) > 0.5) {
      runFlip(tabs, [
        { transform: `translate3d(${dx / zoom}px, ${clampedDy / zoom}px, 0)` },
        { transform: 'translate3d(0, 0, 0)' },
      ], 240);
    }

    // 退回非吸顶时 .tabs 立即恢复透明底，用短时 GPU 残影柔和消散外层玻璃胶囊
    if (!stuck && firstTabsBg && firstTabsBg !== 'rgba(0, 0, 0, 0)' && firstTabsBg !== 'transparent' && typeof tabs.animate === 'function') {
      const ghost = document.createElement('span');
      ghost.className = 'tabs-ghost';
      ghost.setAttribute('aria-hidden', 'true');
      ghost.style.width = `${Math.min(firstTabs.width, lastTabs.width) / zoom}px`;
      ghost.style.height = `${firstTabs.height / zoom}px`;
      ghost.style.top = `${Math.round((lastTabs.height - firstTabs.height) / (2 * zoom))}px`;
      ghost.style.backgroundColor = firstTabsBg;
      if (firstTabsShadow && firstTabsShadow !== 'none') ghost.style.boxShadow = firstTabsShadow;
      tabs.prepend(ghost);
      const anim = ghost.animate([
        { opacity: 1, transform: 'scale(1)' },
        { opacity: 0, transform: 'scale(1.02)' },
      ], { duration: 200, easing: EASE_OUT });
      const drop = () => ghost.remove();
      anim.onfinish = drop;
      anim.oncancel = drop;
    }

    for (const { item, last } of lastTabBoxes) {
      if (!last.rect.width || !last.rect.height || !item.m.rect.width) continue;
      const relX = (item.m.cx - firstTabs.left) - (last.cx - lastTabs.left);
      const relY = (item.m.cy - firstTabs.top) - (last.cy - lastTabs.top);
      const scale = Math.max(0.66, Math.min(1.5, item.m.visualFs / last.visualFs));
      if (Math.abs(relX) > 0.5 || Math.abs(relY) > 0.5 || Math.abs(scale - 1) > 0.02) {
        runFlip(item.el, [
          { transform: `translate3d(${relX / zoom}px, ${relY / zoom}px, 0) scale(${scale})` },
          { transform: 'translate3d(0, 0, 0) scale(1)' },
        ], 240, `${last.originX.toFixed(1)}px ${last.originY.toFixed(1)}px`);
      }
    }
  }

  if (acts && firstActs && lastActs && lastActs.width > 0) {
    const dx = firstActs.left - lastActs.left;
    const dy = Math.max(-48, Math.min(48, firstActs.top - lastActs.top));
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      runFlip(acts, [
        { transform: `translate3d(${dx / zoom}px, ${dy / zoom}px, 0)` },
        { transform: 'translate3d(0, 0, 0)' },
      ], 240);
    }
  }

  if (eyebrow && !stuck) {
    runFlip(eyebrow, [
      { opacity: 0, transform: 'translate3d(0, -8px, 0)' },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
    ], 220);
  }
}
