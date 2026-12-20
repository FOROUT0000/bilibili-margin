import { h, icon, ICONS } from '../dom';
import { formatProgressDuration, type VideoProgressSnapshot } from '../video-progress-core';

const MINUS_ICON = '<path d="M5 12h14"/>';
const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

export class VideoProgressView {
  readonly el: HTMLElement;
  private readonly head: HTMLElement;
  private readonly eyebrow: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly percentEl: HTMLElement;
  private readonly minBtn: HTMLButtonElement;
  private readonly bar: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly episodeCell: HTMLElement;
  private readonly episodeValue: HTMLElement;
  private readonly watchedEl: HTMLElement;
  private readonly totalEl: HTMLElement;
  private readonly docked: boolean;

  private positioned = false;
  private lastKind: VideoProgressSnapshot['kind'] | null = null;
  private drag: { pointerId: number; offsetX: number; offsetY: number } | null = null;

  constructor(container: ParentNode, options: { docked: boolean; onMinimize: () => void }) {
    this.docked = options.docked;
    this.eyebrow = h('div', { class: 'vp-eyebrow' }, '当前视频进度');
    this.titleEl = h('div', { class: 'vp-title' });
    this.percentEl = h('div', { class: 'vp-percent' }, '0.0%');
    this.minBtn = h('button', {
      type: 'button',
      class: 'vp-min',
      'aria-label': '最小化进度面板',
      title: '最小化进度面板',
      'aria-expanded': 'true',
    }, icon(MINUS_ICON));
    this.minBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      options.onMinimize();
    });

    this.head = h('div', { class: 'vp-head' },
      h('div', { class: 'vp-copy' }, this.eyebrow, this.titleEl),
      h('div', { class: 'vp-actions' }, this.percentEl, this.minBtn));

    this.fill = h('i');
    this.bar = h('div', {
      class: 'vp-bar',
      role: 'progressbar',
      'aria-label': '视频播放进度',
      'aria-valuemin': '0',
      'aria-valuemax': '100',
      'aria-valuenow': '0',
    }, this.fill);
    this.episodeValue = h('strong', {}, '第 1 / 1 集');
    this.episodeCell = h('div', { class: 'vp-stat vp-ep' },
      h('span', {}, '分集'),
      this.episodeValue);
    this.watchedEl = h('strong', {}, '0:00');
    this.totalEl = h('strong', {}, '0:00');
    const grid = h('div', { class: 'vp-grid' },
      this.episodeCell,
      h('div', { class: 'vp-stat' }, h('span', {}, '已观看'), this.watchedEl),
      h('div', { class: 'vp-stat' }, h('span', {}, '总时长'), this.totalEl));

    this.el = h('aside', {
      class: `vp${options.docked ? ' vp-docked' : ''}`,
      'aria-label': '视频播放进度',
      hidden: true,
      'data-kind': 'single',
      'data-minimized': 'false',
    }, this.head, this.bar, grid);

    if (!options.docked) this.bindDrag();
    container.append(this.el);
  }

  show(): void {
    const wasHidden = this.el.hidden;
    this.el.hidden = false;
    if (!this.docked && wasHidden && this.positioned) this.clampPosition();
  }

  hide(): void {
    this.el.hidden = true;
  }

  render(snapshot: VideoProgressSnapshot): void {
    this.el.dataset.kind = snapshot.kind;
    this.el.setAttribute('aria-label', snapshot.kind === 'collection' ? '课程合集进度' : '视频播放进度');
    this.eyebrow.textContent = snapshot.kind === 'collection' ? '当前课程进度' : '当前视频进度';

    const title = snapshot.title || '当前视频';
    if (this.titleEl.textContent !== title) this.titleEl.textContent = title;
    if (this.titleEl.title !== title) this.titleEl.title = title;

    const percent = clamp(snapshot.percent, 0, 100);
    const percentText = `${percent.toFixed(1)}%`;
    if (this.percentEl.textContent !== percentText) this.percentEl.textContent = percentText;
    const width = `${percent}%`;
    if (this.fill.style.width !== width) this.fill.style.width = width;
    this.bar.setAttribute('aria-label', snapshot.kind === 'collection' ? '合集学习进度' : '视频播放进度');
    this.bar.setAttribute('aria-valuenow', String(Math.round(percent * 10) / 10));

    this.episodeCell.hidden = snapshot.kind !== 'collection';
    if (snapshot.kind === 'collection') {
      const episodeText = `第 ${snapshot.currentIndex + 1} / ${snapshot.episodes.length} 集`;
      if (this.episodeValue.textContent !== episodeText) this.episodeValue.textContent = episodeText;
    }
    const watchedText = formatProgressDuration(snapshot.watchedSeconds);
    const totalText = formatProgressDuration(snapshot.totalSeconds);
    if (this.watchedEl.textContent !== watchedText) this.watchedEl.textContent = watchedText;
    if (this.totalEl.textContent !== totalText) this.totalEl.textContent = totalText;

    if (!this.docked && this.positioned && !this.el.hidden && this.lastKind && this.lastKind !== snapshot.kind) {
      this.clampPosition();
    }
    this.lastKind = snapshot.kind;
  }

  setMinimized(minimized: boolean): void {
    this.el.dataset.minimized = minimized ? 'true' : 'false';
    this.minBtn.replaceChildren(icon(minimized ? ICONS.plus : MINUS_ICON));
    const label = minimized ? '展开进度面板' : '最小化进度面板';
    this.minBtn.setAttribute('aria-label', label);
    this.minBtn.setAttribute('title', label);
    this.minBtn.setAttribute('aria-expanded', String(!minimized));
    if (!this.docked && this.positioned && !this.el.hidden) {
      const rect = this.el.getBoundingClientRect();
      this.setPosition(rect.left, rect.top);
    }
  }

  setStill(still: boolean): void {
    this.el.classList.toggle('vp-still', still);
  }

  onViewportResize(): void {
    if (!this.docked && this.positioned && !this.el.hidden) this.clampPosition();
  }

  private bindDrag(): void {
    this.head.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      if (event.target instanceof Element && event.target.closest('button')) return;
      const rect = this.el.getBoundingClientRect();
      this.drag = {
        pointerId: event.pointerId,
        offsetX: event.clientX - rect.left,
        offsetY: event.clientY - rect.top,
      };
      this.el.classList.add('vp-dragging');
      this.el.setPointerCapture(event.pointerId);
      event.preventDefault();
    });

    this.el.addEventListener('pointermove', (event) => {
      if (!this.drag || this.drag.pointerId !== event.pointerId) return;
      this.setPosition(event.clientX - this.drag.offsetX, event.clientY - this.drag.offsetY);
    });

    const endDrag = (event: PointerEvent): void => {
      if (!this.drag || this.drag.pointerId !== event.pointerId) return;
      this.el.classList.remove('vp-dragging');
      if (this.el.hasPointerCapture(event.pointerId)) this.el.releasePointerCapture(event.pointerId);
      this.drag = null;
    };
    this.el.addEventListener('pointerup', endDrag);
    this.el.addEventListener('pointercancel', endDrag);
  }

  private setPosition(left: number, top: number): void {
    const rect = this.el.getBoundingClientRect();
    const margin = 8;
    const maxLeft = Math.max(margin, innerWidth - rect.width - margin);
    const maxTop = Math.max(margin, innerHeight - rect.height - margin);
    this.el.style.left = `${Math.round(clamp(left, margin, maxLeft))}px`;
    this.el.style.top = `${Math.round(clamp(top, margin, maxTop))}px`;
    this.el.style.right = 'auto';
    this.el.style.bottom = 'auto';
    this.positioned = true;
  }

  private clampPosition(): void {
    if (!this.positioned) return;
    const rect = this.el.getBoundingClientRect();
    this.setPosition(rect.left, rect.top);
  }
}
