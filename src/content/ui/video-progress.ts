/**
 * Watch-page video / collection progress card.
 * Mirrors Bilibili's native collection DOM to compute collection progress, while ordinary
 * single videos use their own duration. Everything stays local to the page and is calculated
 * from the current playback position; no playback history is stored or uploaded.
 */
import { h, icon, ICONS } from '../dom';
import { every } from '../sched';
import {
  calculateCollectionProgress,
  calculateSingleProgress,
  formatProgressDuration,
  normalizeProgressTitle,
  parseDuration,
  type VideoEpisode,
  type VideoProgressSnapshot,
} from '../video-progress-core';

const MINUS_ICON = '<path d="M5 12h14"/>';
const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

interface EpisodeEntry extends VideoEpisode {
  element: HTMLElement;
}

interface CollectionSource {
  title: string;
  episodes: EpisodeEntry[];
  currentIndex: number;
}

function isVideoRoute(pathname = location.pathname): boolean {
  return /\/(?:[a-z]{2}(?:-[A-Za-z]{2,4})?\/)?video\/(?:BV[0-9A-Za-z]{10}|av\d+)/i.test(pathname);
}

function pageTitle(): string {
  const title = normalizeProgressTitle(
    document.querySelector('h1')?.textContent
      || document.querySelector('.video-title')?.textContent
      || document.querySelector('.tit')?.textContent
      || document.title.replace(/_哔哩哔哩.*$/u, ''),
  );
  return title || '当前视频';
}

function courseTitle(pod: Element): string {
  return normalizeProgressTitle(pod.querySelector('.simple-base-item.head')?.textContent);
}

function readEpisodes(root: Element, selector: string): EpisodeEntry[] {
  return [...root.querySelectorAll<HTMLElement>(selector)]
    .map((element) => {
      const title = normalizeProgressTitle(
        element.querySelector('.title')?.textContent || element.textContent,
      );
      const durationSeconds = parseDuration(element.querySelector('.stats')?.textContent);
      return { element, title, durationSeconds };
    })
    .filter((episode) => episode.title && episode.durationSeconds > 0);
}

function activeEpisodeIndex(episodes: EpisodeEntry[]): number {
  return episodes.findIndex((episode) => episode.element.classList.contains('active'));
}

function urlEpisodeIndex(length: number): number {
  const part = Number(new URLSearchParams(location.search).get('p'));
  return Number.isInteger(part) && part > 0 && part <= length ? part - 1 : 0;
}

function findCollection(): CollectionSource | null {
  const pods = [...document.querySelectorAll<HTMLElement>('.video-pod .pod-item')];
  if (!pods.length) {
    const flatPod = document.querySelector<HTMLElement>('.video-pod');
    if (!flatPod) return null;
    const episodes = readEpisodes(flatPod, '.simple-base-item');
    if (!episodes.length) return null;
    const active = activeEpisodeIndex(episodes);
    return {
      title: pageTitle(),
      episodes,
      currentIndex: active >= 0 ? active : urlEpisodeIndex(episodes.length),
    };
  }

  let matched = pods.find((pod) => pod.querySelector('.simple-base-item.head.active'))
    ?? pods.find((pod) => pod.querySelector('.simple-base-item.page-item.active'));
  if (!matched) {
    const title = pageTitle();
    matched = pods.find((pod) => {
      const podTitle = courseTitle(pod);
      return podTitle && (podTitle === title || title.includes(podTitle) || podTitle.includes(title));
    });
  }
  if (!matched) return null;

  const episodes = readEpisodes(matched, '.simple-base-item.page-item');
  if (!episodes.length) return null;
  const active = activeEpisodeIndex(episodes);
  return {
    title: courseTitle(matched) || pageTitle(),
    episodes,
    currentIndex: active >= 0 ? active : urlEpisodeIndex(episodes.length),
  };
}

function findVideo(): HTMLVideoElement | null {
  const wrap = document.querySelector('.bpx-player-video-wrap');
  return wrap?.querySelector<HTMLVideoElement>('video')
    ?? wrap?.querySelector<HTMLVideoElement>('bwp-video')
    ?? document.querySelector<HTMLVideoElement>(
      ':is(.bpx-player-container, #bilibili-player, .bilibili-player, .bilibili-player-video) :is(video, bwp-video)',
    )
    ?? document.querySelector<HTMLVideoElement>('video, bwp-video');
}

function videoTime(video: HTMLVideoElement | null): number {
  const current = Number(video?.currentTime);
  return Number.isFinite(current) ? Math.max(0, current) : 0;
}

export class VideoProgressController {
  private readonly el: HTMLElement;
  private readonly head: HTMLElement;
  private readonly eyebrow: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly percentEl: HTMLElement;
  private readonly minBtn: HTMLButtonElement;
  private readonly bar: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly episodeCell: HTMLElement;
  private readonly episodeValue: HTMLElement;
  private readonly watchedEl: HTMLElement;
  private readonly totalEl: HTMLElement;

  private enabled = false;
  private disposed = false;
  private minimized = false;
  private positioned = false;
  private lastKind: VideoProgressSnapshot['kind'] | null = null;
  private collection: CollectionSource | null = null;
  private video: HTMLVideoElement | null = null;
  private videoListeners: AbortController | null = null;
  private listeners: AbortController | null = null;
  private podObserver: MutationObserver | null = null;
  private observedPod: Element | null = null;
  private stopTick: (() => void) | null = null;
  private refreshTimer = 0;
  private renderFrame = 0;
  private lastRenderedAt = 0;
  private lastHref = location.href;
  private drag: { pointerId: number; offsetX: number; offsetY: number } | null = null;

  constructor(private readonly container: HTMLElement, enabled = false) {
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
    this.grid = h('div', { class: 'vp-grid' },
      this.episodeCell,
      h('div', { class: 'vp-stat' }, h('span', {}, '已观看'), this.watchedEl),
      h('div', { class: 'vp-stat' }, h('span', {}, '总时长'), this.totalEl));

    this.el = h('aside', {
      class: 'vp',
      'aria-label': '视频播放进度',
      hidden: true,
      'data-kind': 'single',
      'data-minimized': 'false',
    }, this.head, this.bar, this.grid);

    this.bindPanelEvents();
    this.container.append(this.el);
    document.addEventListener('margin:page-dispose', this.onDispose, { once: true });

    if (enabled) this.setEnabled(true);
  }

  setEnabled(enabled: boolean): void {
    if (this.disposed || enabled === this.enabled) return;
    this.enabled = enabled;
    if (enabled) this.start();
    else this.stop();
  }

  private readonly onDispose = (): void => {
    this.dispose();
  };

  private dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.stop();
    this.el.remove();
  }

  private start(): void {
    if (this.listeners) return;
    const controller = new AbortController();
    this.listeners = controller;
    const { signal } = controller;
    addEventListener('resize', this.onResize, { passive: true, signal });
    addEventListener('popstate', this.onNavigate, { signal });
    addEventListener('hashchange', this.onNavigate, { signal });
    document.addEventListener('click', this.onDocumentClick, { capture: true, signal });
    this.stopTick = every(1500, this.onTick, { immediate: true });
    this.sync();
  }

  private stop(): void {
    this.listeners?.abort();
    this.listeners = null;
    this.stopTick?.();
    this.stopTick = null;
    this.videoListeners?.abort();
    this.videoListeners = null;
    this.video = null;
    this.podObserver?.disconnect();
    this.podObserver = null;
    this.observedPod = null;
    clearTimeout(this.refreshTimer);
    this.refreshTimer = 0;
    cancelAnimationFrame(this.renderFrame);
    this.renderFrame = 0;
    this.collection = null;
    this.lastRenderedAt = 0;
    this.hidePanel();
  }

  private readonly onResize = (): void => {
    if (this.positioned && !this.el.hidden) this.clampPosition();
  };

  private readonly onNavigate = (): void => {
    if (!this.enabled) return;
    this.collection = null;
    this.lastHref = location.href;
    this.bindVideo();
    this.syncPodObserver();
    this.refreshStructure();
    this.renderCurrent();
    this.scheduleRefresh(350);
  };

  private readonly onDocumentClick = (event: MouseEvent): void => {
    if (!(event.target instanceof Element)) return;
    if (!event.target.closest('.video-pod, .rcmd-tab, .bpx-player-ctrl-eplist')) return;
    this.scheduleRefresh(400);
  };

  private readonly onTick = (): void => {
    this.sync();
  };

  private readonly onTimeUpdate = (): void => {
    const now = performance.now();
    if (now - this.lastRenderedAt < 1000) return;
    this.lastRenderedAt = now;
    this.requestRender();
  };

  private readonly onMediaMeta = (): void => {
    this.lastRenderedAt = 0;
    this.requestRender();
  };

  private scheduleRefresh(delay: number): void {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = window.setTimeout(() => {
      this.refreshTimer = 0;
      this.sync();
    }, delay);
  }

  private requestRender(): void {
    if (this.renderFrame || this.disposed) return;
    this.renderFrame = requestAnimationFrame(() => {
      this.renderFrame = 0;
      this.renderCurrent();
    });
  }

  private sync(): void {
    if (!this.enabled || this.disposed) return;
    if (location.href !== this.lastHref) {
      this.lastHref = location.href;
      this.collection = null;
    }
    if (!isVideoRoute()) {
      this.hidePanel();
      return;
    }
    this.bindVideo();
    this.syncPodObserver();
    this.refreshStructure();
    this.renderCurrent();
  }

  private bindVideo(): void {
    const video = findVideo();
    if (video === this.video) return;
    this.videoListeners?.abort();
    this.videoListeners = null;
    this.video = video;
    if (!video) return;

    const controller = new AbortController();
    this.videoListeners = controller;
    const { signal } = controller;
    video.addEventListener('timeupdate', this.onTimeUpdate, { signal });
    video.addEventListener('loadedmetadata', this.onMediaMeta, { signal });
    video.addEventListener('durationchange', this.onMediaMeta, { signal });
    video.addEventListener('seeked', this.onMediaMeta, { signal });
    video.addEventListener('emptied', this.onMediaMeta, { signal });
  }

  private syncPodObserver(): void {
    const pod = document.querySelector('.video-pod');
    if (pod === this.observedPod) return;
    this.podObserver?.disconnect();
    this.observedPod = pod;
    if (!pod) return;
    this.podObserver ??= new MutationObserver(() => this.scheduleRefresh(250));
    this.podObserver.observe(pod, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class'],
    });
  }

  private refreshStructure(): void {
    this.collection = findCollection();
  }

  private renderCurrent(): void {
    if (!this.enabled || this.disposed) return;
    if (!isVideoRoute()) {
      this.hidePanel();
      return;
    }

    let collection = this.collection;
    if (collection) {
      const active = activeEpisodeIndex(collection.episodes);
      if (active >= 0) collection.currentIndex = active;
      if (collection.episodes.some((episode) => !episode.element.isConnected)) {
        this.refreshStructure();
        collection = this.collection;
      }
    }

    if (collection) {
      const snapshot = calculateCollectionProgress({
        title: collection.title,
        episodes: collection.episodes,
        currentIndex: collection.currentIndex,
        currentTimeSeconds: videoTime(this.video),
      });
      if (snapshot) this.render(snapshot);
      else this.hidePanel();
      return;
    }

    const video = this.video;
    const duration = Number(video?.duration);
    if (!video || !Number.isFinite(duration) || duration <= 0) {
      this.hidePanel();
      return;
    }
    const snapshot = calculateSingleProgress({
      title: pageTitle(),
      durationSeconds: duration,
      currentTimeSeconds: videoTime(video),
    });
    if (snapshot) this.render(snapshot);
    else this.hidePanel();
  }

  private render(snapshot: VideoProgressSnapshot): void {
    const wasHidden = this.el.hidden;
    this.el.hidden = false;
    this.el.dataset.kind = snapshot.kind;
    this.el.setAttribute('aria-label', snapshot.kind === 'collection' ? '课程合集进度' : '视频播放进度');
    this.eyebrow.textContent = snapshot.kind === 'collection' ? '当前课程进度' : '当前视频进度';

    const title = snapshot.title || pageTitle();
    this.titleEl.textContent = title;
    this.titleEl.title = title;

    const percent = clamp(snapshot.percent, 0, 100);
    this.percentEl.textContent = `${percent.toFixed(1)}%`;
    const width = `${percent}%`;
    if (this.fill.style.width !== width) this.fill.style.width = width;
    this.bar.setAttribute('aria-label', snapshot.kind === 'collection' ? '合集学习进度' : '视频播放进度');
    this.bar.setAttribute('aria-valuenow', String(Math.round(percent * 10) / 10));

    this.episodeCell.hidden = snapshot.kind !== 'collection';
    if (snapshot.kind === 'collection') {
      this.episodeValue.textContent = `第 ${snapshot.currentIndex + 1} / ${snapshot.episodes.length} 集`;
    }
    this.watchedEl.textContent = formatProgressDuration(snapshot.watchedSeconds);
    this.totalEl.textContent = formatProgressDuration(snapshot.totalSeconds);

    const kindChanged = this.lastKind !== snapshot.kind;
    this.lastKind = snapshot.kind;
    if (this.positioned && !wasHidden && kindChanged) this.clampPosition();
  }

  private hidePanel(): void {
    if (this.el.hidden) return;
    this.el.hidden = true;
  }

  private bindPanelEvents(): void {
    this.minBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      this.setMinimized(!this.minimized);
    });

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

  private setMinimized(minimized: boolean): void {
    this.minimized = minimized;
    this.el.dataset.minimized = minimized ? 'true' : 'false';
    this.minBtn.replaceChildren(icon(minimized ? ICONS.plus : MINUS_ICON));
    const label = minimized ? '展开进度面板' : '最小化进度面板';
    this.minBtn.setAttribute('aria-label', label);
    this.minBtn.setAttribute('title', label);
    this.minBtn.setAttribute('aria-expanded', String(!minimized));
    if (this.positioned && !this.el.hidden) {
      const rect = this.el.getBoundingClientRect();
      this.setPosition(rect.left, rect.top);
    }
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
