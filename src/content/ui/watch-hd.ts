/**
 * Arranges the native comments and recommendation panels in HD watch mode. Moves the existing comment
 * node after hydration to preserve its Shadow DOM and drafts, and restores the native layout in
 * wide, fullscreen, and compact viewing modes.
 */
import type { Settings } from '../../shared/settings';
import { every } from '../sched';

// Preserve focus, the draft and connected web components when switching layouts.
function moveComments(parent: Element & { moveBefore?: (child: Node, ref: Node | null) => void }, node: HTMLElement, before: Node | null = null): void {
  if (parent.isConnected && node.isConnected && typeof parent.moveBefore === 'function') {
    parent.moveBefore(node, before);
  } else parent.insertBefore(node, before);
}

export type HdTab = Settings['watchHdTab'];
export const HD_MIN_VIEWPORT_WIDTH = 1024;

export function canEnableWatchHd(input: {
  enabled: boolean;
  innerWidth: number;
  screen: string;
  fullscreen: boolean;
  webscreen: boolean;
  compact: boolean;
  listening: boolean;
  hasContainers: boolean;
}): boolean {
  return input.enabled
    && input.innerWidth >= HD_MIN_VIEWPORT_WIDTH
    && input.screen === 'normal'
    && !input.fullscreen
    && !input.webscreen
    && !input.compact
    && !input.listening
    && input.hasContainers;
}

const HAS_COMMENT_HASH = () => /^#(?:reply\d+|comment)/i.test(location.hash);

/**
 * 播放页 HD 分栏布局控制器：
 * - 等待 B 站 SSR 水合完成后再挂载右侧「评论 / 相关推荐」切换条，并将原生 #commentapp 活体移入右侧槽位（不克隆、保留 Shadow DOM 与草稿）；
 * - 右栏原有的 UP 主卡片、弹幕列表、选集和推荐列表全部留在原生父节点中，通过 CSS 切换显隐，不破坏 Vue 补丁；
 * - 切到宽屏 / 网页全屏 / 全屏 / 小窗 / 窄视口（<1024px）或关闭开关时，自动将 #commentapp 归位至原锚点并退出 HD 模式。
 */
export class WatchHdController {
  private active = false;
  private fullscreenScroll: number | null = null;
  private tab: HdTab;
  private tabsEl: HTMLElement | null = null;
  private slotEl: HTMLElement | null = null;
  private anchorEl: HTMLElement | null = null;
  private startup: MutationObserver | null = null;
  private startupTimer = 0;
  private syncFrame = 0;
  private resizingSelf = false;
  private disposed = false;
  private stopPoll: () => void = () => {};

  constructor(private settings: Settings) {
    this.tab = HAS_COMMENT_HASH() ? 'comments' : settings.watchHdTab;
    this.bindLifecycle();
    this.sync();
  }

  isActive(): boolean {
    return this.active;
  }

  update(next: Settings): void {
    const prev = this.settings;
    this.settings = next;
    if (prev.watchHdTab !== next.watchHdTab) this.setTab(next.watchHdTab);
    if (this.active && prev.watchHdWidth !== next.watchHdWidth) {
      document.documentElement.style.setProperty('--m-hd-width', `${next.watchHdWidth}px`);
      this.notifyPlayerResize();
    }
    this.sync();
  }

  showComments(): boolean {
    if (!this.active) return false;
    this.setTab('comments');
    const right = this.rightPane();
    const target = this.slotEl ?? document.getElementById('commentapp');
    if (right && target) {
      const top = Math.max(0, target.offsetTop - (this.tabsEl?.offsetHeight ?? 48) - 12);
      right.scrollTo({ top, behavior: 'smooth' });
    }
    return true;
  }

  setTab(tab: HdTab): void {
    this.tab = tab;
    if (this.active) document.documentElement.dataset.marginHdTab = tab;
    this.paintTabs();
  }

  private rightPane(): HTMLElement | null {
    const pane = document.querySelector<HTMLElement>('.video-container-v1 .right-container, .playlist-container .playlist-container--right');
    return pane?.querySelector<HTMLElement>('.right-container-inner') ?? pane;
  }

  private commentApp(): HTMLElement | null {
    return document.getElementById('commentapp')
      ?? document.querySelector<HTMLElement>('.playlist-container--left #comment, #margin-hd-comments-slot > #comment');
  }

  private currentScreen(): string {
    const bpx = document.querySelector('.bpx-player-container');
    if (bpx) return bpx.getAttribute('data-screen') ?? 'normal';
    const wrap = document.querySelector<HTMLElement>('#bilibili-player-wrap, .bilibili-player-wrap, .player-wrap');
    if (wrap?.classList.contains('bilibili-player-webscreen') || wrap?.classList.contains('mode-webscreen')) return 'web';
    if (wrap?.classList.contains('bilibili-player-widescreen') || wrap?.classList.contains('mode-widescreen')) return 'wide';
    return 'normal';
  }

  private notifyPlayerResize(): void {
    if (this.resizingSelf) return;
    this.resizingSelf = true;
    requestAnimationFrame(() => {
      try { window.dispatchEvent(new Event('resize')); }
      finally { this.resizingSelf = false; }
    });
  }

  private ensureTabs(): HTMLElement {
    if (this.tabsEl) return this.tabsEl;
    const mk = (id: HdTab, label: string) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'm-hd-tab';
      btn.setAttribute('role', 'tab');
      btn.dataset.tab = id;
      btn.setAttribute('aria-selected', String(this.tab === id));
      btn.textContent = label;
      btn.addEventListener('click', () => this.setTab(id));
      return btn;
    };
    const bar = document.createElement('div');
    bar.id = 'margin-hd-tabs';
    bar.className = 'm-hd-tabs';
    bar.setAttribute('role', 'tablist');
    bar.setAttribute('aria-label', '右侧栏视图');
    bar.append(mk('comments', '评论'), mk('recommend', '相关推荐'));
    bar.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault();
      const next: HdTab = e.key === 'Home' ? 'comments'
        : e.key === 'End' ? 'recommend'
        : this.tab === 'comments' ? 'recommend' : 'comments';
      this.setTab(next);
      bar.querySelector<HTMLButtonElement>(`[data-tab="${next}"]`)?.focus();
    });
    this.tabsEl = bar;
    return bar;
  }

  private paintTabs(): void {
    if (!this.tabsEl) return;
    for (const btn of this.tabsEl.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
      const selected = btn.dataset.tab === this.tab;
      btn.setAttribute('aria-selected', String(selected));
      btn.tabIndex = selected ? 0 : -1;
    }
  }

  private mountIntoRight(right: HTMLElement): void {
    const tabs = this.ensureTabs();
    const up = right.querySelector<HTMLElement>(':scope > .up-panel-container');
    if (up) {
      if (tabs.previousElementSibling !== up) up.after(tabs);
    } else if (right.firstElementChild !== tabs) {
      right.prepend(tabs);
    }
    if (!this.slotEl) {
      this.slotEl = document.createElement('div');
      this.slotEl.id = 'margin-hd-comments-slot';
      this.slotEl.className = 'm-hd-comments-slot';
    }
    if (this.slotEl.previousElementSibling !== tabs) tabs.after(this.slotEl);

    const commentApp = this.commentApp();
    if (commentApp && commentApp.parentElement !== this.slotEl) {
      if (!this.anchorEl) {
        this.anchorEl = document.createElement('span');
        this.anchorEl.id = 'margin-hd-comment-anchor';
        this.anchorEl.hidden = true;
      }
      if (!this.anchorEl.isConnected && commentApp.parentElement) {
        commentApp.before(this.anchorEl);
      }
      moveComments(this.slotEl, commentApp);
      document.dispatchEvent(new Event('margin:hd-comments'));
    }
    this.paintTabs();
  }

  private deactivate(): void {
    const de = document.documentElement;
    const commentApp = this.commentApp();
    if (commentApp && this.slotEl && commentApp.parentElement === this.slotEl) {
      if (this.anchorEl?.isConnected) {
        moveComments(this.anchorEl.parentElement!, commentApp, this.anchorEl);
      } else {
        document.querySelector('.video-container-v1 .left-container, .playlist-container--left')?.append(commentApp);
      }
    }
    this.anchorEl?.remove();
    this.tabsEl?.remove();
    this.slotEl?.remove();
    const wasActive = this.active;
    this.fullscreenScroll = null;
    this.active = false;
    de.classList.remove('margin-watch-hd-active');
    delete de.dataset.marginHdTab;
    de.style.removeProperty('--m-hd-width');
    if (wasActive) {
      document.dispatchEvent(new Event('margin:hd-comments'));
      this.notifyPlayerResize();
    }
  }

  sync(): void {
    if (this.disposed) return;
    const de = document.documentElement;
    const vc = document.querySelector<HTMLElement>('.video-container-v1, .playlist-container');
    const left = vc?.querySelector<HTMLElement>('.left-container, .playlist-container--left');
    const right = this.rightPane();
    const eligible = canEnableWatchHd({
      enabled: this.settings.watchHdLayout,
      innerWidth,
      screen: this.currentScreen(),
      fullscreen: !!document.fullscreenElement,
      webscreen: de.classList.contains('margin-webscreen'),
      compact: de.classList.contains('margin-watch-compact'),
      listening: de.classList.contains('margin-listening-bg'),
      hasContainers: true,
    });

    if (eligible && (!vc || !left || !right) && !this.active && !this.slotEl?.isConnected) return;
    if (!eligible || !vc || !left || !right) {
      delete de.dataset.marginHdPreview;
      // The fullscreen renderer owns the viewport. Keep the live comments tree
      // mounted, including its drafts and pagination, until the player returns.
      if (this.settings.watchHdLayout && this.slotEl?.isConnected &&
        (document.fullscreenElement || this.currentScreen() === 'full')) {
        if (this.active) this.fullscreenScroll = right?.scrollTop ?? 0;
        this.active = false;
        de.classList.remove('margin-watch-hd-active');
        return;
      }
      if (this.active || this.tabsEl?.isConnected || this.slotEl?.isConnected) this.deactivate();
      return;
    }

    // 与 watch-card.ts 一致：等待 B 站 SSR 水合移除 data-server-rendered 后再移动 #commentapp。
    if (vc.closest('[data-server-rendered]') || vc.querySelector('[data-server-rendered]')) return;
    delete de.dataset.marginHdPreview;
    this.stopStartup();

    const wasActive = this.active;
    this.active = true;
    de.classList.add('margin-watch-hd-active');
    de.dataset.marginHdTab = this.tab;
    de.style.setProperty('--m-hd-width', `${this.settings.watchHdWidth}px`);
    this.mountIntoRight(right!);
    if (!wasActive) {
      if (this.fullscreenScroll !== null) {
        right.scrollTop = this.fullscreenScroll;
        this.fullscreenScroll = null;
      } else scrollTo({ top: 0, behavior: 'instant' });
      this.notifyPlayerResize();
    }
  }

  private scheduleSync(): void {
    if (this.disposed || this.resizingSelf || this.syncFrame) return;
    this.syncFrame = requestAnimationFrame(() => {
      this.syncFrame = 0;
      this.sync();
    });
  }

  private stopStartup(): void {
    this.startup?.disconnect();
    this.startup = null;
    clearTimeout(this.startupTimer);
  }

  private bindLifecycle(): void {
    const onResize = () => this.scheduleSync();
    const onHash = () => { if (HAS_COMMENT_HASH()) this.showComments(); };
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('hashchange', onHash);
    document.addEventListener('fullscreenchange', onResize);
    const classObserver = new MutationObserver(() => this.scheduleSync());
    classObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    this.startup = new MutationObserver(() => this.scheduleSync());
    this.startup.observe(document.documentElement, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['data-server-rendered'],
    });
    this.startupTimer = window.setTimeout(() => this.stopStartup(), 10_000);
    this.stopPoll = every(1500, () => {
      if (this.settings.watchHdLayout) this.sync();
    });

    const cleanup = () => {
      this.disposed = true;
      this.stopStartup();
      this.stopPoll();
      classObserver.disconnect();
      cancelAnimationFrame(this.syncFrame);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('hashchange', onHash);
      document.removeEventListener('fullscreenchange', onResize);
      this.deactivate();
    };
    document.addEventListener('margin:page-dispose', cleanup, { once: true });
  }
}
