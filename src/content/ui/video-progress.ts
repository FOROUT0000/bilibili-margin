/**
 * Watch-page video / collection progress controller.
 * Mirrors Bilibili's native collection DOM to compute collection progress, while ordinary
 * single videos use their own duration. The panel can float at the bottom-right or dock into
 * the right rail above the episode list. Everything stays local; no playback history is stored.
 */
import type { VideoProgressMode } from '../../shared/settings';
import { every } from '../sched';
import {
  calculateCollectionProgress,
  calculateSingleProgress,
  normalizeProgressTitle,
  parseDuration,
  type VideoEpisode,
  type VideoProgressSnapshot,
} from '../video-progress-core';
import vpCss from '../styles/video-progress.css?inline';
import { VideoProgressView } from './video-progress-view';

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
  const episodes = [...root.querySelectorAll<HTMLElement>(selector)]
    .map((element) => {
      const title = normalizeProgressTitle(
        element.querySelector('.title')?.textContent || element.textContent,
      );
      const durationSeconds = parseDuration(element.querySelector('.stats')?.textContent);
      return { element, title, durationSeconds };
    });
  // An incomplete list changes both the active index and the total. Fall back to this video.
  return episodes.every(episode => episode.title && episode.durationSeconds > 0) ? episodes : [];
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
  private readonly floatingView: VideoProgressView;
  private readonly dockHost: HTMLElement;
  private readonly dockedView: VideoProgressView;

  private enabled = false;
  private disposed = false;
  private minimized = false;
  private still = false;
  private mode: VideoProgressMode;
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

  constructor(container: HTMLElement) {
    this.mode = 'floating';
    const onMinimize = () => this.setMinimized(!this.minimized);
    this.floatingView = new VideoProgressView(container, { docked: false, onMinimize });
    this.dockHost = document.createElement('div');
    this.dockHost.id = 'margin-video-progress-dock';
    this.dockHost.hidden = true;
    const dockRoot = this.dockHost.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = vpCss;
    container.append(style.cloneNode(true));
    dockRoot.append(style);
    this.dockedView = new VideoProgressView(dockRoot, { docked: true, onMinimize });
    document.addEventListener('margin:page-dispose', this.onDispose, { once: true });
  }

  update(enabled: boolean, mode: VideoProgressMode, still = this.still): void {
    if (this.disposed) return;
    this.setStill(still);
    const nextMode: VideoProgressMode = mode === 'docked' ? 'docked' : 'floating';
    const modeChanged = nextMode !== this.mode;
    this.mode = nextMode;
    if (enabled !== this.enabled) {
      this.enabled = enabled;
      if (enabled) this.start();
      else this.stop();
    } else if (enabled && modeChanged) {
      this.sync();
    } else if (!enabled && modeChanged) {
      this.hidePanel();
    }
  }

  private readonly onDispose = (): void => {
    this.dispose();
  };

  private dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.stop();
    this.floatingView.el.remove();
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
    this.stopTick = every(1500, this.onTick);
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
    this.dockHost.remove();
  }

  private readonly onResize = (): void => {
    this.floatingView.onViewportResize();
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
    if (location.href !== this.lastHref || this.video !== findVideo() ||
        this.observedPod !== document.querySelector('.video-pod') ||
        (this.mode === 'docked' && !this.dockHost.isConnected)) this.sync();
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
      characterData: true,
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
    if (this.mode === 'docked') {
      this.floatingView.hide();
      if (this.placeDock()) {
        this.dockHost.hidden = false;
        this.dockedView.show();
        this.dockedView.render(snapshot);
        return;
      }
      this.dockHost.hidden = true;
      this.dockedView.hide();
    } else {
      this.dockHost.hidden = true;
      this.dockedView.hide();
    }
    this.floatingView.show();
    this.floatingView.render(snapshot);
  }

  private hidePanel(): void {
    this.floatingView.hide();
    this.dockedView.hide();
    this.dockHost.hidden = true;
  }

  private placeDock(): boolean {
    const right = document.querySelector<HTMLElement>('.right-container, .playlist-container--right');
    if (!right) return false;
    if (right.closest('[data-server-rendered]') || right.querySelector('[data-server-rendered]')) return false;

    const inner = right.querySelector<HTMLElement>('.right-container-inner') ?? right;
    const pod = inner.querySelector<HTMLElement>('.video-pod, .base-video-sections-v1, .multi-page-v1')
      ?? right.querySelector<HTMLElement>('.video-pod, .base-video-sections-v1, .multi-page-v1');
    const parent = pod?.parentElement ?? inner;
    let before: Element | null = pod;
    if (!before) {
      const up = inner.querySelector<HTMLElement>(':scope > .up-panel-container');
      let next = up?.nextElementSibling ?? inner.firstElementChild ?? null;
      while (next?.matches('#margin-hd-tabs, #margin-hd-comments-slot, #margin-video-progress-dock')) {
        next = next.nextElementSibling;
      }
      before = next;
    }
    if (this.dockHost.parentElement !== parent || (before && this.dockHost.nextElementSibling !== before)) {
      parent.insertBefore(this.dockHost, before);
    }
    this.dockHost.hidden = false;
    return this.dockHost.isConnected;
  }

  private setMinimized(minimized: boolean): void {
    this.minimized = minimized;
    this.floatingView.setMinimized(minimized);
    this.dockedView.setMinimized(minimized);
  }

  private setStill(still: boolean): void {
    this.still = still;
    this.floatingView.setStill(still);
    this.dockedView.setStill(still);
  }
}
