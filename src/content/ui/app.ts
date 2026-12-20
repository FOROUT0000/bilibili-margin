/**
 * Home recommendation feed main app (MarginApp): mounts under a Shadow DOM root, assembling the MARGIN
 * top bar, Hero search, Recommendation / Following / classic-source tab feeds, favorites drawer,
 * command palette and video modal; batch-window loading + preload, dynamically exported by pages/home.ts per route.
 */
import { dislike, popular, RecommendationFeed, type RecommendScene, type Video } from '../api/feed';
import { openBili } from '../navigation';
import { appDislike, appRecommended } from '../api/appfeed';
import type { BiliId } from '../../shared/json';
import { noteNegative, rerank, resetRank } from '../rank';
import { followClassics, resetClassics } from '../api/space';
import { followedVideos, followingLive } from '../api/dyn';
import { CLASSIC_SOURCES, loadSettings, normalizeHomeOrder, saveSettings, setSettingsMembership, type ClassicSource, type HomeSection, type Settings } from '../../shared/settings';
import { BATCH_QUEUE_MAX, batchCount, batchIndexOf, batchStartOf, newContentStart, trimmedStart } from '../../shared/batch';
import { BackgroundLayer } from '../bg/background';
import { FilterRuntime } from '../filter-runtime';
import { targetOfVideo } from '../filter-targets';
import { videoCard, skeleton, refreshCardFollow } from './card';
import { toast } from './controls';
import { h, icon, ICONS, guardTyping, revealInContainer } from '../dom';
import { createFavorites } from './favorites';
import { COURSE_ENTRY, createHeader, SITE_LINKS, type Header } from './header';
import { shouldPlayIntro, setIntroActive } from '../intro-gate';
import { createHeroSearch } from './hero-search';
import { createFootprintCard } from './footprint';
import { createWeather } from './weather';
import type { BinaryTheme, SunMoon } from './sun-moon';
import { attachPreview } from './preview';
import { attachRecommendationFeedback } from './recommendation-feedback';
import { createSettingsPanel, type SettingsPanel } from './settings-panel';
import type { Sheet } from './sheet';
import { filtersIn } from './liquid-glass';
import { createCommandPalette } from './command-palette';
import { createContextMenu } from './context-menu';
import { bindCardMenu } from './card-menu';
import { mountCardPlayback } from './card-play';
import { createLaterDrawer } from './drawer';
import { uiReducedMotion as reducedMotion } from '../motion';
import { fadeTheme, ThemeWriter } from './theme-writer';
import css from '../styles/index';
import { mountUpdateNotice } from './update-notice';
import { mountUpdateReminder } from './update-reminder';
import { attachNavigationGlass } from './navigation-glass';
import { attachTakeoverScrollBridge } from './scroll-bridge';
import { attachTabsIndicator, setBarStuck } from './tabs-indicator';

type Tab = Settings['homeDefaultTab'];
type Snap = { tab: Tab; items: Video[]; page: number; appIdx: BiliId; followOffset: string; done: boolean; batchStart: number };

const disconnected = (err?: unknown) => !chrome.runtime?.id || /extension context invalidated/i.test(String(err));
const disconnectText = '当前页面已与映间断开连接';
const reloadPage = () => location.reload();

export class MarginApp {
  readonly host: HTMLElement;
  private root: ShadowRoot;
  private app!: HTMLElement;
  private grid!: HTMLElement;
  private status!: HTMLElement;
  private sentinel!: HTMLElement;
  private sunMoon!: SunMoon;
  private head!: Header;
  private bg = new BackgroundLayer();
  private bgStart = 0;
  private panel!: SettingsPanel;
  private fav!: Sheet;
  private foot: HTMLElement | null = null;
  private cardCache = new Map<Video, HTMLElement>();
  private stopPreview: () => void = () => {};
  private live?: { paint(): void; stop(): void };
  private dash!: HTMLElement;
  private wx: ReturnType<typeof createWeather> | null = null;
  private tab: Tab;
  private classicSources!: HTMLElement;
  private recommendations = new RecommendationFeed();
  private recommendationRequest = new AbortController();
  private recommendationScene: RecommendScene = 'scroll';
  /** App 推荐流的翻页游标（上一批最后一张卡的 idx） */
  private appIdx: BiliId = 0;
  private followOffset = '';
  private appHinted = false;
  private page = 1;
  private loading = false;
  /** 换一批进行中：按钮转圈，旧列表留在屏幕上等新一批就绪 */
  private refreshBtn: HTMLElement | null = null;
  /** 吸顶分类栏：换一批后滚到它吸住的位置，即视频区顶部 */
  private barEl: HTMLElement | null = null;
  /** 分类栏前的定位标记（不参与吸顶），用来算分类栏的流式位置 */
  private barMarkEl: HTMLElement | null = null;
  private anchorTimer = 0;
  private done = false;
  private items: Video[] = [];
  private seen = new Set<string>();
  /** 批次窗口起点（items 下标）；只有推荐标签的批次导航使用 */
  private batchStart = 0;
  private renderedBatchSize = 0;
  /** 批次模式下本次会话隐藏的视频：不裁队列，避免窗口下标错位 */
  private gone = new Set<string>();
  private batchBar!: HTMLElement;
  private batchPrev!: HTMLButtonElement;
  private batchNext!: HTMLButtonElement;
  private batchGo!: HTMLButtonElement;
  private batchBusy = false;
  /** 正在飞行的预载；末批加载会先等它落地，避免两路请求撞同一轮推荐 */
  private prefetching: Promise<boolean> | null = null;
  /** 一次预载约多少条（一轮推荐），用来判断前方还剩多少内容 */
  private pageSize = 24;
  private batchRender = 0;
  private filter!: FilterRuntime;
  private gen = 0;
  private fillRetry = 0;
  private media = matchMedia('(prefers-color-scheme: dark)');
  private themeWriter = new ThemeWriter();

  constructor(private settings: Settings) {
    this.tab = settings.homeDefaultTab;
    this.filter = new FilterRuntime(settings);
    this.host = h('div', { id: 'margin-root' });
    this.root = this.host.attachShadow({ mode: 'open' });
    guardTyping(this.host);
    this.root.append(h('style', {}, css));
    this.render();
    this.applyTheme(undefined, true);
    this.media.addEventListener('change', () => this.applyTheme());
  }

  update(s: Settings): void {
    s = this.themeWriter.sync(s);
    if (this.app) { if (this.app.dataset.glass !== s.glass) this.app.dataset.glass = s.glass; if (this.app.dataset.glassPreset !== s.glassPreset) this.app.dataset.glassPreset = s.glassPreset; }
    this.app.classList.toggle('margin-ui-still', !s.uiEffects);
    const prev = this.settings;
    this.settings = s;
    this.app.classList.toggle('header-static', this.settings.headerStatic);
    if (prev.headerStatic !== s.headerStatic) {
      this.syncHeroAway();
      this.measureStickyBar?.();
    }
    if (this.filter.update(s)) this.repaint();
    if ((prev.appFeed !== s.appFeed || prev.rerank !== s.rerank) && this.tab === 'rcmd') this.reload();
    if (prev.classicSources.join() !== s.classicSources.join()) {
      this.classicSources.querySelectorAll<HTMLButtonElement>('[data-src]').forEach(button => {
        button.setAttribute('aria-pressed', String(s.classicSources.includes(button.dataset.src as ClassicSource)));
      });
      this.tabMem.delete('classic');
      if (this.tab === 'classic') this.reload();
      else resetClassics();
    }
    if (prev.footprint !== s.footprint || prev.weather !== s.weather) this.syncDash();
    if (prev.cols !== s.cols) this.app.dataset.cols = String(s.cols || "auto");
    if (prev.homeTextSize !== s.homeTextSize) this.grid.style.setProperty('--home-title', `${s.homeTextSize}px`);
    if (!s.liveHoverPreview) this.live?.stop();
    if (prev.homeWidth !== s.homeWidth) this.app.dataset.homeWidth = s.homeWidth;
    if (prev.homeHide.join() !== s.homeHide.join()) { this.cardCache.clear(); this.syncHide(); this.repaint(); }
    const order = normalizeHomeOrder(s.homeOrder);
    if (order.join('|') !== this.orderKey) this.applyOrder(order);
    if (prev.reduceMotion !== s.reduceMotion || prev.theme !== s.theme || JSON.stringify(prev.bg) !== JSON.stringify(s.bg)) this.applyTheme();
    this.head.setMsgRemind(s.msgRemind);
    this.applyBatchSettings(prev);
    this.panel.sync(s);
  }

  private resolvedTheme(): 'light' | 'dark' {
    const t = this.settings.theme;
    return t === 'auto' ? (this.media.matches ? 'dark' : 'light') : t;
  }

  private applyTheme(fade?: number, first = false): void {
    const t = this.sunMoon.set(this.resolvedTheme());
    this.app.dataset.theme = t;
    this.app.dataset.bg = this.settings.bg.mode;
    this.app.dataset.cols = String(this.settings.cols || 'auto');
    this.app.dataset.homeWidth = this.settings.homeWidth;
    this.app.classList.toggle('margin-reduce', this.settings.reduceMotion);
    this.app.classList.toggle('margin-ui-still', !this.settings.uiEffects);
    this.app.classList.toggle('header-static', this.settings.headerStatic);
    cancelAnimationFrame(this.bgStart);
    const start = () => {
      this.bgStart = 0;
      this.bg.apply(this.settings.bg, t, fade)
        .catch(() => console.warn('[MARGIN] 背景暂时不可用'))
        .then(() => this.panel?.sync(this.settings));
    };
    if (first && (this.settings.bg.mode === 'fixed' || this.settings.bg.mode === 'random')) {
      // 先让首批卡片绘制一帧。网络较慢时，背景也无需等待推荐请求完成。
      const deadline = performance.now() + 140;
      const wait = (now: number) => {
        if (!this.host.isConnected) return;
        this.bgStart = requestAnimationFrame(this.loading && !this.items.length && now < deadline ? wait : start);
      };
      this.bgStart = requestAnimationFrame(wait);
    } else start();
  }

  /** 首页顶部的足迹 / 天气：按设置显示；天气卡第一次打开时才创建（关着就不请求天气） */
  private syncDash(): void {
    const s = this.settings;
    if (s.footprint) {
      this.foot ??= createFootprintCard();
      if (!this.foot.isConnected) this.dash.prepend(this.foot);
    } else this.foot?.remove();
    if (s.weather) {
      this.wx ??= createWeather(() => {
        this.panel.sheet.open();
        requestAnimationFrame(() => {
          const control = this.panel.sheet.el.querySelector<HTMLElement>('[aria-label="允许外部辅助服务"]');
          const section = control?.closest('[role="tabpanel"]');
          if (section?.id) this.panel.sheet.el.querySelector<HTMLButtonElement>(`[aria-controls="${section.id}"]`)?.click();
          revealInContainer(control, control?.closest<HTMLElement>('.stg-body') ?? this.panel.sheet.body, { block: 'center' });
          control?.focus({ preventScroll: true });
        });
      });
      if (!this.wx.el.isConnected) this.dash.append(this.wx.el);
    } else {
      this.wx?.dispose();
      this.wx = null;
    }
    this.dash.hidden = !s.footprint && !s.weather;
  }

  private cardOpts() { return { more: true, hide: new Set<string>(this.settings.homeHide), inlineTime: true }; }

  /** 复用最近两轮常见长度的列表，限制引用数，长时间翻页时可以回收旧节点。 */
  private cardFor(v: Video, index: number): HTMLElement {
    let card = this.cardCache.get(v);
    // 完成后的操作按钮按原来的重画语义恢复，避免在其他页面移除稍后再看后不能重新加入。
    if (card?.querySelector('.card-later[data-state="ok"]')) card = undefined;
    if (card) { this.cardCache.delete(v); refreshCardFollow(card); }
    else card = videoCard(v, index, this.cardOpts());
    this.cardCache.set(v, card);
    if (this.cardCache.size > 240) this.cardCache.delete(this.cardCache.keys().next().value!);
    return card;
  }

  /** 不感兴趣（v0.46）：先从网格里淡出，再把反馈发给 B 站推荐；撤销会一并取消反馈 */
  private async nope(v: Video, el: HTMLElement): Promise<void> {
    this.cardCache.delete(v);
    const batch = this.batchOn();
    const at = this.items.indexOf(v);
    if (batch) this.gone.add(v.bvid);
    else if (at >= 0) this.items.splice(at, 1);
    el.classList.add('gone');
    window.setTimeout(() => { el.remove(); this.padBatch(); this.fillIfShort(); }, 220);
    try {
      noteNegative(v.mid);
      const fb = (cancel = false) => (v.goto === 'app' ? appDislike(v, 1, cancel) : dislike(v, 1, cancel));
      await fb();
      toast(this.app, '好的，以后少推这类视频', { label: '撤销', run: async () => {
        await fb(true).catch(() => {});
        if (this.gone.delete(v.bvid)) this.repaint();
        else if (!this.items.includes(v)) { this.items.splice(Math.max(0, at), 0, v); this.repaint(); }
      } });
    } catch (e) {
      toast(this.app, `没能告诉 B 站：${(e as Error).message || '请先登录'}，这张卡片只在本次隐藏`);
    }
  }
  private headEl!: HTMLElement;
  private heroEl!: HTMLElement;
  private heroAway = false;
  private measureStickyBar?: () => void;
  private mainEl!: HTMLElement;
  private sectionNodes = new Map<HomeSection, Node[]>();
  private orderKey = '';
  /** 首页部件显隐（v0.43）：只切 data-hide，CSS 负责藏；搜索框藏起来时顶栏的小搜索框回来 */
  private syncHide(): void {
    const hide = this.settings.homeHide;
    this.app.dataset.hide = hide.join(' ');
    const noHero = hide.includes('search');
    this.headEl.classList.toggle('no-search', !noHero);
    this.bg.setFocus(noHero ? null : this.heroEl);
    this.measureStickyBar?.();
    this.syncHeroAway();
  }

  private syncHeroAway(): void {
    let away = false;
    if (!this.settings.headerStatic && this.app.isConnected && !this.settings.homeHide.includes('search') && !this.app.classList.contains('hs-open')) {
      const headRect = this.headEl.getBoundingClientRect();
      const heroRect = this.heroEl.getBoundingClientRect();
      const headerBottom = headRect.bottom || 72;
      away = this.heroAway ? heroRect.top < headerBottom + 8 : heroRect.top <= headerBottom;
    }
    this.heroAway = away;
    this.headEl.classList.toggle('hs-away', away);
    this.app.classList.toggle('hs-away', away);
  }

  /** 按设置顺序移动同一批节点；不重建 DOM，吸顶/无限滚动/预览/事件都保留 */
  private applyOrder(value: HomeSection[]): void {
    if (!this.mainEl) return;
    const order = normalizeHomeOrder(value);
    this.orderKey = order.join('|');
    for (const id of order) {
      const nodes = this.sectionNodes.get(id);
      if (nodes) this.mainEl.append(...nodes);
    }
    this.measureStickyBar?.();
    this.syncHeroAway();
  }

  private showFoot(): void {
    if (!this.settings.footprint) { toast(this.app, '足迹热力图已关闭', { label: '打开', run: () => saveSettings({ footprint: true }) }); return; }
    this.app.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
    if (!reducedMotion()) this.foot?.animate([{ boxShadow: '0 0 0 2px var(--accent)' }, { boxShadow: '0 0 0 0 transparent' }], { duration: 1200, easing: 'ease-out' });
  }

  private render(): void {
    this.panel = createSettingsPanel(() => this.settings, () => this.bg.shader);
    this.fav = createFavorites((g) => attachPreview(g, () => this.settings.hoverPreview), () => this.settings.favDirect, this.filter);
    this.dash = h('div', { class: 'dash' });
    this.syncDash();
    // v0.20：足迹卡片改用 21st Glass Calendar 的 CSS 玻璃，不再走 GL 折射透镜
    const later = createLaterDrawer(() => this.app, this.filter);
    const palette = createCommandPalette([
      { id: 'refresh', title: '换一批推荐', cat: '操作', icon: ICONS.refresh, keys: ['刷新', 'refresh'], run: () => this.reload(true) },
      { id: 'rcmd', title: '看推荐', cat: '跳转', icon: ICONS.moments, keys: ['首页'], run: () => (this.app.querySelector('.tab[data-tab=rcmd]') as HTMLElement)?.click() },
      { id: 'classic', title: '老片回顾', cat: '跳转', icon: ICONS.history, keys: ['老片', 'classic'], run: () => (this.app.querySelector('.tab[data-tab=classic]') as HTMLElement)?.click() },
      { id: 'popular', title: '看热门', cat: '跳转', icon: ICONS.heat, keys: ['popular', '排行'], run: () => (this.app.querySelector('.tab[data-tab=popular]') as HTMLElement)?.click() },
      { id: 'following', title: '看关注的 UP 的最新投稿', cat: '跳转', icon: ICONS.user, keys: ['关注', 'follow'], run: () => (this.app.querySelector('.tab[data-tab=following]') as HTMLElement)?.click() },
      { id: 'fav', title: '打开收藏夹', cat: '操作', icon: ICONS.fav, keys: ['收藏'], run: () => this.fav.open() },
      { id: 'foot', title: '看足迹', desc: '一年的 B 站热力图', cat: '跳转', icon: ICONS.heat, keys: ['热力图', '足迹'], run: () => this.showFoot() },
      { id: 'theme', title: '切换亮色 / 暗色', cat: '操作', icon: ICONS.moon, keys: ['主题', '夜间', 'dark', 'light'], run: () => this.sunMoon.toggle() },
      { id: 'wallpaper-studio', title: '打开动态壁纸库', desc: '管理本地视频与 Steam 431960 动态壁纸', cat: '操作', icon: ICONS.play, keys: ['壁纸', '动态壁纸', '背景', 'wallpaper', 'steam', '431960'], run: () => { void chrome.runtime.sendMessage({ margin: 'open-wallpaper-manager' }); } },
      { id: 'settings', title: '打开设置', cat: '操作', icon: ICONS.gear, keys: ['背景', '过滤', '屏蔽'], run: () => this.panel.sheet.open() },
      { id: 'top', title: '回到顶部', cat: '操作', icon: ICONS.top, run: () => this.app.scrollTo({ top: 0, behavior: 'smooth' }) },
      { id: 'later', title: '稍后再看', cat: '跳转', icon: ICONS.later, keys: ['watchlater'], run: () => later.open() },
      { id: 'moments', title: '动态', cat: '跳转', icon: ICONS.moments, run: () => openBili('https://t.bilibili.com/') },
      { id: 'live', title: '直播', cat: '跳转', icon: ICONS.live, keys: ['live', 'zhibo'], run: () => openBili('https://live.bilibili.com/') },
      { id: 'message', title: '消息', cat: '跳转', icon: ICONS.message, run: () => openBili('https://message.bilibili.com/') },
      { id: 'history', title: '观看历史', cat: '跳转', icon: ICONS.history, run: () => openBili('https://www.bilibili.com/history') },
      { id: 'off', title: '本次回到 B 站原版', cat: '操作', icon: ICONS.exit, keys: ['原版', '关闭'], run: () => { sessionStorage.setItem('margin:off', '1'); location.reload(); } },
    ]);
    const cm = createContextMenu();
    const head = createHeader({ onTheme: t => this.selectTheme(t), onThemeReveal: fade => {
      fadeTheme(this.app, fade);
      this.applyTheme(fade);
    }, onSearch: (q, origin) => palette.open(q, origin), onSettings: () => this.panel.sheet.open(), msgRemind: () => this.settings.msgRemind, filter: this.filter, tabs: [
      ...SITE_LINKS,
      'separator',
      { title: '收藏', icon: ICONS.fav, run: () => this.fav.open() },
      { title: '稍后', icon: ICONS.later, run: () => later.open() },
      COURSE_ENTRY,
      { title: '足迹', icon: ICONS.heat, run: () => this.showFoot() },
    ] });
    this.sunMoon = head.sunMoon;
    this.head = head;
    const header = head.el;

    const tabs = h('div', { class: 'tabs', role: 'tablist' });
    const mkTab = (id: Tab, label: string) => {
      const b = h('button', { class: 'tab', role: 'tab', type: 'button', 'aria-selected': String(id === this.tab), onclick: () => this.switchTab(id, tabs) }, label);
      b.dataset.tab = id;
      return b;
    };
    tabs.append(mkTab('rcmd', '推荐'), mkTab('popular', '热门'), mkTab('following', '关注'), mkTab('live', '直播'), mkTab('classic', '老片回顾'));
    const sourceLabels: Record<ClassicSource, string> = { follow: '关注', like: '点赞', coin: '投币', fav: '收藏' };
    const classicSources = this.classicSources = h('div', { class: 'classic-sources', role: 'group', 'aria-label': '老片回顾来源' },
      ...CLASSIC_SOURCES.map(source => h('button', {
        type: 'button', 'data-src': source, 'aria-pressed': String(this.settings.classicSources.includes(source)),
        onclick: () => {
          const current = this.settings.classicSources;
          const next = current.includes(source) ? current.filter(item => item !== source) : [...current, source];
          if (!next.length) { toast(this.app, '至少保留一种回顾来源'); return; }
          void setSettingsMembership({ key: 'classicSources', item: source, included: !current.includes(source) }).catch(() => toast(this.app, '回顾来源保存失败，请重试'));
        },
      }, sourceLabels[source])));
    const rank = h('a', { class: 'ghost rank-link', href: 'https://www.bilibili.com/v/popular/rank/all', target: '_blank', rel: 'noopener', 'aria-label': '打开 B 站排行榜' },
      icon(ICONS.heat), h('span', {}, '排行榜'));
    const refresh = h('button', { class: 'ghost refresh', type: 'button', title: '换一批', onclick: () => this.reload(true) }, icon(ICONS.refresh), h('span', {}, '换一批'));
    this.refreshBtn = refresh;
    // 上一批（评论区 K-aloy：习惯 biliplus 的首页回退）：换一批之后可以回到刚才那批，再点一次又回来
    this.backBtn = h('button', { class: 'ghost refresh back', type: 'button', title: '回到上一批', hidden: true, onclick: () => this.restore() }, icon(ICONS.back), h('span', {}, '上一批'));

    // 推荐批次导航（v0.53）：左右箭头翻批，中间换一批；开启时占据分类栏原来的「换一批」位置
    this.batchPrev = h('button', { class: 'batch-btn', type: 'button', title: '上一批', 'aria-label': '上一批', onclick: () => this.showBatch(this.batchAt - 1) }, icon(ICONS.back)) as HTMLButtonElement;
    this.batchGo = h('button', { class: 'batch-btn go', type: 'button', title: '换一批', 'aria-label': '换一批', onclick: () => void this.appendBatch() }, icon(ICONS.refresh)) as HTMLButtonElement;
    this.batchNext = h('button', { class: 'batch-btn', type: 'button', title: '下一批', 'aria-label': '下一批', onclick: () => this.nextBatch() }, icon(ICONS.chevronRight)) as HTMLButtonElement;
    this.batchBar = h('div', { class: 'batch-bar', hidden: '', role: 'group', 'aria-label': '推荐批次导航' }, this.batchPrev, this.batchGo, this.batchNext);

    // 吸顶时分类栏变成液态玻璃胶囊，日期行收起
    head.el.classList.add('no-search');
    const barMark = h('div', { class: 'bar-mark', 'aria-hidden': 'true' });
    this.barMarkEl = barMark;
    // 首页主搜索：居中大胶囊（和搜索页同款），顶栏的小搜索框在首页隐藏，避免两个入口
    const heroS = createHeroSearch(() => this.app);
    const hero = heroS.el;
    this.headEl = head.el; this.heroEl = hero;
    const bar = h('div', { class: 'bar', 'data-tab': this.tab }, h('div', { class: 'eyebrow' }, h('span', {}, todayLabel()), h('span', { class: 'en' }, 'For You'), h('span', { class: 'no' }, issueNo())), h('div', { class: 'bar-row' }, tabs, h('div', { class: 'bar-acts' }, classicSources, rank, this.backBtn, refresh, this.batchBar)));
    this.barEl = bar;

    this.grid = h('section', { class: 'grid home-grid', 'aria-live': 'polite' });
    this.grid.style.setProperty('--home-title', `${this.settings.homeTextSize}px`);
    this.status = h('div', { class: 'status' });
    this.sentinel = h('div', { class: 'sentinel' });
    this.stopPreview = attachPreview(this.grid, () => this.settings.hoverPreview);

    const exit = h('button', {
      class: 'ghost small home-exit', type: 'button', title: '本次回到 B 站原版首页', 'aria-label': '本次回到 B 站原版首页',
      onclick: () => { sessionStorage.setItem('margin:off', '1'); location.reload(); },
    }, icon(ICONS.exit), h('span', {}, '原版'));

    const footer = h('footer', { class: 'foot' }, h('span', {}, '映间 MARGIN · 非 B 站官方'));
    const main = h('main', { class: 'main' });
    this.mainEl = main;
    this.sectionNodes = new Map<HomeSection, Node[]>([
      ['hero', [heroS.scrim, hero]],
      ['dash', [this.dash]],
      ['toolbar', [barMark, bar]],
      ['feed', [this.grid, this.status, this.sentinel]],
      ['footer', [footer]],
    ]);
    this.app = h('div', { class: 'app home', 'data-glass': this.settings.glass, 'data-glass-preset': this.settings.glassPreset },
      this.bg.el,
      header,
      main,
      exit,
      this.panel.sheet.el,
      this.fav.el,
      palette.el,
      later.el,
      cm.el,
    );
    // 标记抽屉状态；大面板使用实底，可见背景保持动态。
    const resumeFeed = () => {
      if (!this.feedActive()) return;
      if (this.batchOn()) {
        if (!this.items.length) void this.loadFirstBatch();
        else this.maybePreload();
      } else this.fillIfShort();
    };
    mountCardPlayback(this.root, this.app, this.bg, resumeFeed);
    attachRecommendationFeedback(this.grid, this.app, this.recommendations, () => this.tab === 'rcmd' && !this.settings.appFeed);
    document.addEventListener('visibilitychange', resumeFeed);
    this.root.append(this.app);
    attachTakeoverScrollBridge(this.app);
    this.applyOrder(this.settings.homeOrder);
    // 汇流背景的点线汇向首页搜索栏（搜索框隐藏时汇向屏幕中心）
    this.syncHide();
    this.syncBatchBar();
    if (shouldPlayIntro(this.settings.intro, this.settings.reduceMotion)) {
      // 开场引擎（WebGL，约 37KB）按需加载；加载前先用同色底板盖住首页，避免闪一下
      const theme = this.resolvedTheme();
      const cover = h('div', { class: 'intro', role: 'presentation', style: `background:${theme === 'dark' ? '#111112' : '#f5f4f1'}` });
      this.app.append(cover);
      setIntroActive(true);
      import('./intro/intro').then((m) => { void m.playIntro(this.app, theme); requestAnimationFrame(() => cover.remove()); })
        .catch((e) => { console.error('[MARGIN] intro', e); cover.remove(); setIntroActive(false); });
    }
    let scrollT = 0;
    let heroFrame = 0;
    let heroNearTop = true;
    let stickAt = Infinity, releaseAt = -Infinity;
    const nextStuck = () => {
      const y = this.app.scrollTop;
      return bar.classList.contains('stuck') ? y > releaseAt : y >= stickAt;
    };
    const syncBarStuck = () => setBarStuck(bar, nextStuck(), tabsInd);
    this.app.addEventListener('scroll', () => {
      if (!heroFrame && (heroNearTop || nextStuck() !== bar.classList.contains('stuck'))) {
        heroFrame = requestAnimationFrame(() => {
          heroFrame = 0;
          if (heroNearTop) this.syncHeroAway();
          syncBarStuck();
        });
      }
      this.bg.redraw();
      if (!scrollT) this.bg.cap(30);
      clearTimeout(scrollT);
      scrollT = window.setTimeout(() => {
        scrollT = 0;
        // 滚过首屏后背景基本被卡片盖住，30 帧就够；回到首屏恢复满帧
        this.bg.cap(this.app.scrollTop > innerHeight * 0.8 ? 30 : 0);
        this.fillIfShort();
      }, 160);
    }, { passive: true });
    const lg = filtersIn(this.root);
    attachNavigationGlass(head, lg);
    const tabsInd = attachTabsIndicator(tabs);
    void refresh; void rank; void classicSources;
    bindCardMenu(this.grid, cm, () => this.app, { onBlock: (x) => this.blockUp(x), onLater: () => later.open(), onDislike: (x, el) => this.nope(x, el) });
    const favGrid = this.fav.el.querySelector('.fav-grid') as HTMLElement | null;
    if (favGrid) bindCardMenu(favGrid, cm, () => this.app, { onLater: () => later.open() });
    // Measure the sentinel in scroll-content coordinates only when layout changes.
    // Scroll events (including scrollbar jumps) use the latest scrollTop and the
    // same hysteresis. A queued intersection record cannot reverse a newer scroll.
    this.measureStickyBar = () => {
      const mark = barMark.getBoundingClientRect();
      const top = this.app.getBoundingClientRect().top
        + (this.app.classList.contains('header-static') ? 0 : 72);
      releaseAt = this.app.scrollTop + mark.top - top;
      stickAt = releaseAt + mark.height;
      syncBarStuck();
    };
    const stickySizes = new ResizeObserver(this.measureStickyBar);
    stickySizes.observe(this.app);
    stickySizes.observe(main);
    for (const section of main.children) stickySizes.observe(section);
    this.measureStickyBar();
    document.addEventListener('margin:page-dispose', () => {
      this.recommendationRequest.abort();
      stickySizes.disconnect();
      cancelAnimationFrame(this.bgStart);
      cancelAnimationFrame(heroFrame);
      this.measureStickyBar = undefined;
    }, { once: true });
    // 大搜索框进入顶栏前交接，避免透过透明顶栏看到两个搜索框；滚出首屏后跳过逐帧几何读取。
    new IntersectionObserver(([e]) => {
      heroNearTop = !!e?.isIntersecting;
      this.syncHeroAway();
    }, {
      root: this.app, rootMargin: '-72px 0px 0px 0px', threshold: [0, 0.25, 0.5, 0.75, 1],
    }).observe(hero);
    hero.addEventListener('focusout', () => requestAnimationFrame(() => this.syncHeroAway()));
    this.syncHeroAway();

    new IntersectionObserver((es) => { if (!this.batchOn() && es.some((e) => e.isIntersecting)) this.load(); }, { root: this.app, rootMargin: '900px 0px' }).observe(this.sentinel);
    new ResizeObserver(() => {
      if (!this.batchOn() || !this.items.length) return;
      const size = this.batchSize;
      if (size === this.renderedBatchSize) return;
      this.batchStart = batchStartOf(this.batchStart, size);
      this.renderWindow();
      this.maybePreload();
    }).observe(this.grid);
    // 从个人空间等页面的入口跳回首页时直接打开对应面板：bilibili.com/#fav、#bangumi、#cinema、#later
    const hashOpen = () => {
      const k = location.hash.slice(1);
      if (k !== 'fav' && k !== 'bangumi' && k !== 'cinema' && k !== 'later') return;
      history.replaceState(null, '', location.pathname + location.search);
      if (k === 'later') later.open();
      else dispatchEvent(new CustomEvent('margin:open-fav', { cancelable: true, detail: k === 'fav' ? undefined : { tab: k } }));
    };
    hashOpen();
    addEventListener('hashchange', hashOpen);
    mountUpdateNotice(this.app);
    mountUpdateReminder(this.app);

    this.load();
  }

  private async selectTheme(next: BinaryTheme): Promise<void> {
    this.settings = { ...this.settings, theme: next };
    // The eclipse reveals the new theme at totality. Avoid repainting the old theme at click time.
    if (!this.sunMoon.el.classList.contains('moving')) this.applyTheme(0);
    try { await this.themeWriter.save(next); }
    catch {
      this.update(await loadSettings().catch(() => this.settings));
      toast(this.app, '主题设置保存失败，请重试');
    }
  }

  private switchTab(id: Tab, tabs: HTMLElement): void {
    // 设置里打开「点击分类标签刷新列表」后，点当前分类标签等于换一批，保留「上一批」可回退（PR #33）
    if (id === this.tab) { if (this.settings.tabRefresh) this.reload(true); return; }
    this.stopPreview();
    // 每个 tab 记住自己的列表和滚动位置（v0.50，B 站评论建议）：切回来接着看，不回到顶部
    if (this.items.length) this.tabMem.set(this.tab, { s: this.snapshot()!, top: this.app.scrollTop, back: this.snap });
    this.batchBusy = false;
    this.prefetching = null;
    this.batchRender++;
    this.recommendationRequest.abort();
    this.recommendationRequest = new AbortController();
    this.tab = id;
    this.live = undefined;
    if (this.barEl) this.barEl.dataset.tab = id;
    tabs.querySelectorAll<HTMLElement>('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === id)));
    this.syncBatchBar();
    const m = this.tabMem.get(id);
    if (!m) { this.reload(false, Math.min(this.app.scrollTop, this.videoTop())); return; }
    this.recommendationScene = 'scroll';
    this.tabMem.delete(id);
    const s = m.s!;
    this.gen++;
    clearTimeout(this.fillRetry); this.fillRetry = 0;
    this.items = s.items.slice();
    this.seen = new Set(s.items.map((v) => v.bvid));
    this.page = s.page; this.appIdx = s.appIdx; this.followOffset = s.followOffset; this.done = s.done;
    this.batchStart = s.batchStart;
    this.loading = false;
    this.refreshBusy(false);
    this.snap = m.back;
    if (this.backBtn) this.backBtn.hidden = !this.snap;
    this.status.replaceChildren();
    this.repaint(m.top);
  }

  private tabMem = new Map<Tab, { s: Snap; top: number; back: Snap | null }>();

  private backBtn: HTMLElement | null = null;
  private snap: Snap | null = null;

  private snapshot(): typeof this.snap {
    return { tab: this.tab, items: this.items.slice(), page: this.page, appIdx: this.appIdx, followOffset: this.followOffset, done: this.done, batchStart: this.batchStart };
  }

  private restore(): void {
    const s = this.snap;
    if (!s || s.tab !== this.tab || this.batchOn()) return;
    this.snap = this.snapshot();
    this.recommendationRequest.abort();
    this.recommendationRequest = new AbortController();
    this.recommendationScene = 'scroll';
    this.gen++;
    clearTimeout(this.fillRetry); this.fillRetry = 0;
    this.items = s.items.slice();
    this.seen = new Set(s.items.map((v) => v.bvid));
    this.page = s.page; this.appIdx = s.appIdx; this.followOffset = s.followOffset; this.done = s.done;
    this.loading = false;
    this.refreshBusy(false);
    this.status.replaceChildren();
    this.app.scrollTo({ top: this.videoTop() });
    this.repaint();
  }

  /** 扩展重载后，旧标签页必须重新注入脚本。保留列表，交给用户决定何时刷新。 */
  private offerReload(err: unknown, inline = false): boolean {
    if (!disconnected(err)) return false;
    if (inline) {
      this.grid.style.minHeight = '';
      this.status.replaceChildren(h('span', {}, disconnectText), h('button', { class: 'ghost small', type: 'button', onclick: reloadPage }, '刷新页面'));
    } else {
      toast(this.app, disconnectText, { label: '刷新页面', run: reloadPage });
    }
    return true;
  }

  private reload(keep = false, top = 0): void {
    if (this.tab === 'live') { this.live = undefined; keep = false; }
    if (this.batchOn()) { if (keep) void this.appendBatch(); else this.resetBatch(); return; }
    if (keep && this.refreshBtn?.getAttribute('aria-busy') === 'true') return;
    this.recommendationRequest.abort();
    this.recommendationRequest = new AbortController();
    this.recommendationScene = 'refresh';
    const prev = { snap: this.snap, page: this.page, appIdx: this.appIdx, followOffset: this.followOffset, done: this.done };
    const gen = ++this.gen;
    clearTimeout(this.fillRetry); this.fillRetry = 0;
    this.snap = keep && this.items.length ? this.snapshot() : null;
    if (this.backBtn) this.backBtn.hidden = !this.snap;
    this.grid.querySelectorAll('.card.sk').forEach((n) => n.remove());
    this.status.replaceChildren();
    this.done = false;
    this.loading = false;
    if (!keep || this.tab !== 'popular' || prev.done) this.page = 1;
    if (!keep) this.appIdx = 0;
    this.followOffset = '';
    resetRank();
    if (this.tab === 'classic') resetClassics();
    if (!keep) {
      this.refreshBusy(false);
      clearTimeout(this.anchorTimer);
      this.app.style.overflowAnchor = 'none';
      this.grid.style.minHeight = top > 0 ? `${this.app.clientHeight}px` : '';
      this.grid.replaceChildren();
      this.items = [];
      this.seen.clear();
      this.load();
      this.app.scrollTo({ top, behavior: 'instant' });
      this.anchorTimer = window.setTimeout(() => { this.app.style.overflowAnchor = ''; }, 600);
      return;
    }
    // #39：换一批时旧列表留在原位，等新一批拉齐后整块替换；中途不再清空网格 / 闪骨架
    void this.swapFeed(gen, prev);
  }

  /** 换一批：旧列表撑到新一批就绪，整块替换后回到视频区顶部；本来就在页面顶部时原地刷新，不往下跳 */
  private async swapFeed(gen: number, prev: { snap: Snap | null; page: number; appIdx: BiliId; followOffset: string; done: boolean }): Promise<void> {
    const fresh = { items: [] as Video[], seen: new Set<string>() };
    const frag = document.createDocumentFragment();
    const previousVideos = this.tab === 'rcmd' || this.tab === 'popular' ? this.seen : null;
    const target = this.videoTop();
    // 已经停在视频区顶部以上（含页面最顶部）就不动，只有往下翻过才拉回来
    const stay = this.app.scrollTop <= target;
    // 新列表比旧列表短时 scrollTop 会被夹上去、露出顶部区块：先按目标位置估个卡数，在旧列表还看得见时拉够
    const want = stay ? this.app.scrollTop : target;
    const need = want > 0 ? this.cardsToCover(want) : 0;
    let got = 0;
    this.loading = true;
    this.refreshBusy(true);
    try {
      for (let batches = 0; batches < 4; batches++) {
        if (batches && (this.done || (got > 0 && got >= need))) break;
        let list = await this.fetchBatchRetry(fresh, gen, batches === 0 ? 'refresh' : 'scroll');
        if (!list || gen !== this.gen) return;
        if (previousVideos) list = list.filter((v) => !previousVideos.has(v.bvid) && !this.gone.has(v.bvid));
        await this.filter.prepare(list.map((v) => v.bvid));
        if (gen !== this.gen) return;
        const added = this.appendCards(list, fresh, frag);
        got += added;
        // 已经拉到东西、下一批却全是重复 / 被过滤：再拉也是空转
        if (!added && got) break;
      }
      if (gen !== this.gen) return;
      if (previousVideos && !got) throw new Error(this.tab === 'popular' ? '暂时没有新的热门视频' : '暂时没有新的推荐视频');
      this.items = fresh.items;
      this.seen = fresh.seen;
      // 换列表时关掉滚动锚定：否则吸顶栏展开/收起、骨架进出会让浏览器反复补偿 scrollTop，页面来回滑
      clearTimeout(this.anchorTimer);
      this.app.style.overflowAnchor = 'none';
      this.grid.replaceChildren(frag);
      this.grid.style.minHeight = '';
      // 整块换掉时不做入场动画：否则新卡片会从透明淡入，看起来又像整页闪了一下
      this.grid.querySelectorAll('.card').forEach((n) => n.classList.add('still'));
      if (this.done) this.status.replaceChildren(h('span', {}, '没有更多了'));
      // 翻过视频区才拉回顶部；本来就在顶部就原地不动。不做长距离平滑滚动，避免一路划过顶部区块
      if (!stay) this.app.scrollTop = target;
      // 吸顶栏收起动画约 0.4s，锚定要多关一会儿，别在动画尾巴上再补偿一次
      this.anchorTimer = window.setTimeout(() => { this.app.style.overflowAnchor = ''; }, 600);
    } catch (err) {
      if (gen !== this.gen) return;
      // 失败时旧列表原样保留，游标和「上一批」也退回去，不影响继续浏览
      this.snap = prev.snap;
      if (this.backBtn) this.backBtn.hidden = !this.snap;
      this.page = prev.page; this.appIdx = prev.appIdx; this.followOffset = prev.followOffset; this.done = prev.done;
      if (this.offerReload(err)) return;
      toast(this.app, `换一批失败：${(err as Error).message}`);
    } finally {
      if (gen === this.gen) { this.loading = false; this.refreshBusy(false); }
    }
    if (gen === this.gen) requestAnimationFrame(() => this.fillIfShort());
  }

  /** 换完后要让 scrollTop = want 仍然站得住，至少需要多少张卡（按旧网格行高估算，宁可多一行） */
  private cardsToCover(want: number): number {
    const cols = getComputedStyle(this.grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
    const cards = this.grid.querySelectorAll('.card:not(.sk)').length;
    const rows = Math.max(1, Math.ceil(cards / cols));
    const rowH = Math.max(160, this.grid.getBoundingClientRect().height / rows);
    const appTop = this.app.getBoundingClientRect().top;
    const gridTop = this.grid.getBoundingClientRect().top - appTop + this.app.scrollTop;
    const wantH = Math.max(0, want + this.app.clientHeight - gridTop);
    return (Math.ceil(wantH / rowH) + 1) * cols;
  }

  /** 视频区顶部：分类栏滚到吸顶位置，第一行卡片正好从栏下开始。
   *  sticky 元素的 offsetTop / rect 会随吸顶变化，所以用 bar-mark 和 grid 算流式位置；
   *  首页区块可排序，取两者中靠上的那个（默认是分类栏在前）。 */
  private videoTop(): number {
    const bar = this.barEl, mark = this.barMarkEl;
    if (!bar || !mark) return 0;
    const zoom = Number(getComputedStyle(this.app).getPropertyValue('--margin-zoom')) || 1;
    const sticky = (parseFloat(getComputedStyle(bar).top) || 0) * zoom;
    const appTop = this.app.getBoundingClientRect().top;
    const flowTop = (el: Element) => el.getBoundingClientRect().top - appTop + this.app.scrollTop;
    const markTop = flowTop(mark), gridTop = flowTop(this.grid);
    if (markTop > gridTop) return Math.max(0, gridTop - sticky);
    // 多滚过完整标记，落在吸顶缓冲带外。
    return Math.max(0, markTop - sticky + mark.getBoundingClientRect().height + 1);
  }

  private refreshBusy(on: boolean): void {
    if (this.batchGo) {
      this.batchGo.classList.toggle('busy', on);
      this.batchGo.setAttribute('aria-busy', String(on));
    }
    if (!this.refreshBtn) return;
    this.refreshBtn.classList.toggle('busy', on);
    if (on) this.refreshBtn.setAttribute('aria-busy', 'true');
    else this.refreshBtn.removeAttribute('aria-busy');
  }

  /** 过滤条件变化后，用已加载的数据重画网格 */
  private repaint(top?: number): void {
    if (this.tab === 'live') { this.live?.paint(); return; }
    if (this.batchOn()) { this.renderWindow(top); return; }
    const gen = this.gen;
    void this.filter.prepare(this.items.map((v) => v.bvid)).then(() => {
      if (gen !== this.gen) return;
      const shown = this.items.filter((v) => !this.gone.has(v.bvid) && this.filter.allows(targetOfVideo(v)));
      const restoreTop = top ?? this.app.scrollTop;
      clearTimeout(this.anchorTimer);
      this.app.style.overflowAnchor = 'none';
      this.stopPreview();
      const cards = shown.map((v, i) => this.cardFor(v, i));
      cards.forEach(c => c.classList.add('still'));
      this.grid.replaceChildren(...cards);
      this.grid.style.minHeight = '';
      this.app.scrollTo({ top: restoreTop, behavior: 'instant' });
      this.anchorTimer = window.setTimeout(() => { this.app.style.overflowAnchor = ''; }, 600);
      this.fillIfShort();
    });
  }

  private async blockUp(v: Video): Promise<void> {
    const before = this.settings.filters.ups;
    if (before.includes(v.author) || before.includes(String(v.mid))) return;
    await saveSettings({ filters: { ups: [...before, v.author] } });
    // 顺便告诉 B 站推荐「不想看此 UP 主」（失败不影响本地屏蔽）
    noteNegative(v.mid, 2);
    if (v.goto === 'app') appDislike(v, 4).catch(() => {});
    else if (v.trackId) dislike(v, 4).catch(() => {});
    toast(this.app, `已屏蔽「${v.author}」`, { label: '撤销', run: () => saveSettings({ filters: { ups: this.settings.filters.ups.filter((u) => u !== v.author) } }) });
  }

  private feedActive(): boolean { return !document.hidden && !this.app.classList.contains('sheeted'); }

  /** IntersectionObserver 只在「进入 / 离开」时触发：加载完哨兵还停在可视范围里、或被过滤掉一整批时不会再响，
   *  所以加载结束和滚动停下后都按滚动容器的剩余高度再查一次（用户反馈：滚到底有概率不再刷新） */
  private fillIfShort(repeats = 0): void {
    if (!this.feedActive() || this.fillRetry || this.batchOn() || this.done || this.loading || !this.sentinel.isConnected) return;
    const a = this.app;
    const left = a.scrollHeight - a.scrollTop - a.clientHeight;
    const r = this.sentinel.getBoundingClientRect();
    if (left < 1200 || r.top < innerHeight + 900) this.load(0, 0, repeats);
  }

  /** 批次导航只在推荐标签生效；开启期间由悬浮条接管翻页，不再随滚动补页 */
  private batchOn(): boolean { return this.tab === 'rcmd' && this.settings.batchNav; }
  private get batchSize(): number {
    if (!this.settings.batchAutoSize) return this.settings.batchSize;
    const columns = Number(getComputedStyle(this.app).getPropertyValue('--cols')) || 6;
    return columns * 2;
  }
  private get batchTotal(): number { return batchCount(this.items.length, this.batchSize); }
  private get batchAt(): number { return batchIndexOf(this.batchStart, this.batchSize); }

  private syncBatchBar(): void {
    if (!this.batchBar) return;
    const on = this.batchOn();
    this.batchBar.hidden = !on;
    this.app.classList.toggle('batchnav', on);
    if (!on) return;
    const i = this.batchAt;
    const prevOff = i <= 0;
    // 右箭头始终可用：末批点击按需加载，预载开启时通常已经领先一批
    const nextOff = i < 0;
    // 隐藏的箭头用 visibility 留出槽位，刷新键始终居中
    this.batchPrev.dataset.off = String(prevOff);
    this.batchNext.dataset.off = String(nextOff);
    this.batchPrev.disabled = prevOff || this.batchBusy;
    this.batchNext.disabled = nextOff || this.batchBusy;
    this.batchGo.hidden = !this.settings.batchRefresh;
    this.batchGo.disabled = this.batchBusy;
    if (!this.batchBusy) this.batchGo.removeAttribute('aria-busy');
  }

  private nextBatch(): void {
    if (this.batchAt >= this.batchTotal - 1) { void this.loadNextBatch(); return; }
    this.showBatch(this.batchAt + 1);
  }

  /** 末批右箭头：预载在飞时等它落地再翻；预载没有落地才显式加载 */
  private async loadNextBatch(): Promise<void> {
    if (this.batchBusy || this.loading) return;
    const gen = this.gen;
    if (this.prefetching) await this.prefetching;
    if (gen !== this.gen || !this.batchOn() || this.batchBusy) return;
    if (this.batchAt < this.batchTotal - 1) { this.showBatch(this.batchAt + 1); return; }
    await this.appendBatch(false);
  }

  private showBatch(index: number): void {
    if (!this.batchOn() || this.batchBusy) return;
    const n = this.batchTotal;
    if (index < 0 || index >= n) return;
    this.batchStart = batchStartOf(index * this.batchSize, this.batchSize);
    // 批次模式停用了随滚动自动补页，翻批原地替换内容，不挪滚动位置
    this.renderWindow();
    this.maybePreload();
  }

  /** 批次模式渲染当前窗口；过滤与「不感兴趣」都只影响显示，不动队列 */
  private renderWindow(top?: number): void {
    const token = ++this.batchRender;
    const start = this.batchStart;
    this.renderedBatchSize = this.batchSize;
    const win = this.items.slice(start, start + this.renderedBatchSize);
    this.syncBatchBar();
    void this.filter.prepare(win.map((v) => v.bvid)).then(() => {
      if (token !== this.batchRender || !this.batchOn()) return;
      const shown = win.filter((v) => !this.gone.has(v.bvid) && this.filter.allows(targetOfVideo(v)));
      const restoreTop = top ?? this.app.scrollTop;
      // 换批时关掉滚动锚定：旧卡片被整体换掉会让浏览器重新选锚点，把 scrollTop 挪走
      clearTimeout(this.anchorTimer);
      this.app.style.overflowAnchor = 'none';
      this.stopPreview();
      const cards = shown.map((v, i) => this.cardFor(v, i));
      cards.forEach(c => c.classList.add('still'));
      this.grid.replaceChildren(...cards);
      this.padBatch();
      this.status.replaceChildren();
      this.app.scrollTo({ top: restoreTop, behavior: 'instant' });
      this.anchorTimer = window.setTimeout(() => { this.app.style.overflowAnchor = ''; }, 600);
    });
  }

  /** 本批不足预设条数时用空白卡片补齐，保持网格行数和页面高度稳定 */
  private padBatch(): void {
    if (!this.batchOn()) return;
    this.grid.querySelectorAll<HTMLElement>(':scope > .card.blank').forEach((n) => n.remove());
    const real = [...this.grid.querySelectorAll<HTMLElement>(':scope > .card:not(.sk)')];
    const missing = Math.max(0, this.batchSize - real.length);
    if (!missing) return;
    const height = real.length ? Math.max(...real.map((c) => c.offsetHeight)) : 0;
    const frag = skeleton(missing);
    frag.querySelectorAll<HTMLElement>('.card').forEach((c) => {
      c.classList.add('blank');
      c.setAttribute('aria-hidden', 'true');
      if (height) c.style.minHeight = `${height}px`;
    });
    this.grid.append(frag);
  }

  /** 清空队列并从第一页重新开始（进入推荐标签、切换推荐来源、开关批次导航） */
  private resetBatch(): void {
    this.recommendationRequest.abort();
    this.recommendationRequest = new AbortController();
    this.recommendationScene = 'refresh';
    this.gen++;
    this.batchRender++;
    this.batchBusy = false;
    this.prefetching = null;
    this.refreshBusy(false);
    this.snap = null;
    if (this.backBtn) this.backBtn.hidden = true;
    clearTimeout(this.fillRetry); this.fillRetry = 0;
    this.items = [];
    this.seen = new Set<string>();
    this.batchStart = 0;
    this.loading = false;
    this.page = 1; this.appIdx = 0; this.done = false;
    resetRank();
    this.grid.querySelectorAll('.card.sk').forEach((n) => n.remove());
    this.grid.replaceChildren();
    this.status.replaceChildren();
    this.app.scrollTo({ top: 0 });
    this.syncBatchBar();
    void this.loadFirstBatch();
  }

  /** 队列只保留最近 BATCH_QUEUE_MAX 条；返回裁掉的条数，窗口起点随之左移 */
  private trimQueue(): number {
    const over = this.items.length - BATCH_QUEUE_MAX;
    if (over <= 0) return 0;
    this.items.splice(0, over);
    this.batchStart = trimmedStart(this.batchStart, over);
    return over;
  }

  /** 批次模式下的一页：只为窗口取数据，不随滚动继续加载 */
  private async loadFirstBatch(attempt = 0): Promise<void> {
    if (!this.feedActive() || this.loading) return;
    this.loading = true;
    const gen = this.gen;
    const sk = skeleton(12);
    const skNodes = [...sk.childNodes];
    this.grid.append(sk);
    this.status.replaceChildren();
    let ok = false;
    try {
      const list = await this.fetchBatch();
      if (gen !== this.gen) return;
      skNodes.forEach((n) => (n as Element).remove());
      this.items = [];
      this.seen = new Set<string>();
      for (const v of list) {
        if (this.seen.has(v.bvid)) continue;
        this.seen.add(v.bvid); this.items.push(v);
      }
      this.batchStart = 0;
      this.renderWindow();
      ok = true;
    } catch (err) {
      if (gen !== this.gen) return;
      skNodes.forEach((n) => (n as Element).remove());
      if (this.offerReload(err, true)) return;
      if (attempt < 2) { this.loading = false; window.setTimeout(() => { if (gen === this.gen) void this.loadFirstBatch(attempt + 1); }, 800 * (attempt + 1)); return; }
      this.status.replaceChildren(h('span', {}, `加载失败：${(err as Error).message}`), h('button', { class: 'ghost small', type: 'button', onclick: () => void this.loadFirstBatch() }, '重试'));
    } finally {
      if (gen === this.gen) {
        this.loading = false;
        if (ok) { this.pageSize = Math.max(1, this.items.length); this.maybePreload(); }
      }
    }
  }

  /** 换一批追加一页并回到视频首行；末批箭头沿用当前位置，失败保留当前窗口。 */
  private async appendBatch(refresh = true): Promise<void> {
    if (!this.batchOn() || this.batchBusy || this.loading) return;
    let gen = this.gen;
    const top = refresh ? Math.min(this.app.scrollTop, this.videoTop()) : undefined;
    this.batchBusy = true;
    this.refreshBusy(true); this.syncBatchBar();
    let ok = false;
    try {
      // 预载在飞时先等它落地：既不复用旧结果，也不在同一轮推荐上重复请求
      if (this.prefetching) await this.prefetching;
      if (gen !== this.gen || !this.batchOn()) return;
      gen = ++this.gen;
      const before = this.items.length;
      let added = 0;
      for (let tries = 0; tries < 2 && added === 0; tries++) {
        const list = await this.fetchBatchRetry({ items: this.items, seen: this.seen }, gen, refresh && tries === 0 ? 'refresh' : 'scroll');
        if (!list || gen !== this.gen) return;
        for (const v of list) {
          if (this.seen.has(v.bvid)) continue;
          this.seen.add(v.bvid); this.items.push(v); added++;
        }
      }
      if (gen !== this.gen) return;
      if (!added) { toast(this.app, '这次没有新视频，稍后再试'); return; }
      this.pageSize = Math.max(this.pageSize, added);
      const over = this.trimQueue();
      this.batchStart = newContentStart(before, over, this.batchSize);
      this.renderWindow(top);
      ok = true;
    } catch (err) {
      if (gen === this.gen && !this.offerReload(err)) toast(this.app, `换一批失败：${(err as Error).message}`);
    } finally {
      if (gen === this.gen) {
        this.batchBusy = false;
        this.refreshBusy(false);
        this.syncBatchBar();
        if (ok) this.maybePreload();
      }
    }
  }

  /** 预载一轮：加载、换一批或翻到预载内容时，前方不足一轮就继续补，始终留住一轮预载 */
  private maybePreload(): void {
    if (!this.feedActive() || !this.batchOn() || this.batchBusy || this.loading || !this.settings.batchPrefetch || this.prefetching) return;
    const ahead = this.items.length - (this.batchStart + this.batchSize);
    if (ahead >= this.pageSize) return;
    const task = this.runPrefetch();
    this.prefetching = task;
    void task.then((grew) => {
      if (this.prefetching !== task) return;
      this.prefetching = null;
      // 拿到新内容后继续补齐（例如每批条数大于一轮时）；没有增长就停下，交给末批右箭头
      if (grew) this.maybePreload();
    }, () => { if (this.prefetching === task) this.prefetching = null; });
  }

  private async runPrefetch(): Promise<boolean> {
    const gen = this.gen;
    const before = this.items.length;
    try {
      const list = await this.fetchBatchRetry({ items: this.items, seen: this.seen }, gen);
      if (!list || gen !== this.gen) return false;
      let added = 0;
      for (const v of list) {
        if (this.seen.has(v.bvid)) continue;
        this.seen.add(v.bvid); this.items.push(v); added++;
      }
      if (!added) return false;
      this.pageSize = Math.max(this.pageSize, added);
      this.trimQueue();
      this.syncBatchBar();
      // 末批可能因为队列到头而少几条：新内容落地后重绘当前窗口，别停在空白占位
      const end = this.batchStart + this.batchSize;
      if (before < end && this.items.length >= end) this.renderWindow();
      return true;
    } catch {
      // 预载失败保持静默；末批右箭头会按需重试
      return false;
    }
  }

  /** 设置里改动批次导航：开关重建队列，条数则围绕当前位置重新切窗 */
  private applyBatchSettings(prev: Settings): void {
    const s = this.settings;
    const sizeChanged = prev.batchSize !== s.batchSize || prev.batchAutoSize !== s.batchAutoSize;
    if (prev.batchNav !== s.batchNav) {
      if (this.tab === 'rcmd') {
        this.recommendationRequest.abort();
        this.recommendationRequest = new AbortController();
        this.recommendationScene = 'scroll';
        this.gen++; this.batchRender++;
        this.loading = false; this.batchBusy = false; this.prefetching = null;
        this.refreshBusy(false);
      }
      if (this.batchOn()) {
        this.batchStart = batchStartOf(this.batchStart, this.batchSize);
        if (this.items.length) this.renderWindow(); else this.resetBatch();
      } else {
        this.batchStart = 0;
        this.repaint();
        this.fillIfShort();
      }
    } else if (sizeChanged && this.batchOn()) {
      this.batchStart = batchStartOf(this.batchStart, this.batchSize);
      this.renderWindow();
    }
    // 打开预载、刚启用批次导航或每批条数变大时，立即补足前方内容
    if (s.batchPrefetch && this.batchOn() && (prev.batchNav !== s.batchNav || prev.batchPrefetch !== s.batchPrefetch || sizeChanged)) this.maybePreload();
    this.syncBatchBar();
  }

  /** 按当前分类拉一批视频，游标随之前进；ctx 是换一批时用的独立去重 / 重排上下文 */
  private async fetchBatch(ctx?: { items: Video[]; seen: Set<string> }, scene = this.recommendationScene): Promise<Video[]> {
    if (!chrome.runtime?.id) throw new Error(disconnectText);
    const gen = this.gen;
    let list: Video[];
    if (this.tab === 'rcmd' && this.settings.appFeed) {
      // App 推荐流（v0.48 实验）：一批 10 来个，连取两批凑够一屏
      const a = await appRecommended(this.appIdx);
      if (gen !== this.gen) return [];
      const b = await appRecommended(a.next);
      if (gen !== this.gen) return [];
      this.appIdx = b.next;
      list = [...a.list, ...b.list];
      if (!a.personal && !this.appHinted) { this.appHinted = true; toast(this.app, '正在用 App 推荐（未授权，不是个性化的）。在设置 → 实验功能里扫码授权'); }
    } else if (this.tab === 'rcmd') {
      const columns = getComputedStyle(this.grid).gridTemplateColumns.split(' ').filter(Boolean).length;
      const signal = this.recommendationRequest.signal;
      const first = await this.recommendations.load(scene, columns, signal);
      if (gen !== this.gen) return [];
      const second = await this.recommendations.load('scroll', columns, signal);
      if (gen !== this.gen) return [];
      this.recommendationScene = 'scroll';
      list = [...first, ...second];
    } else if (this.tab === 'following') {
      const signal = this.recommendationRequest.signal;
      const r = await followedVideos(this.followOffset, signal);
      if (gen !== this.gen) return [];
      list = r.list;
      this.followOffset = r.offset;
      this.done = !r.more;
    } else if (this.tab === 'classic') {
      const r = await followClassics(this.recommendationRequest.signal, this.settings.classicSources);
      if (gen !== this.gen) return [];
      list = r.list;
      this.done = r.done;
    } else {
      const r = await popular(this.page, this.recommendationRequest.signal);
      if (gen !== this.gen) return [];
      this.page++;
      list = r.list;
      this.done = r.done;
    }
    if (this.tab === 'rcmd' && this.settings.rerank) {
      const items = ctx?.items ?? this.items;
      const seen = ctx?.seen ?? this.seen;
      list = await rerank(list, items.slice(-3).map((x) => x.mid), seen).catch(() => list);
    }
    if (!chrome.runtime?.id) throw new Error(disconnectText);
    return list;
  }

  /** 换一批时静默重试两次，和列表加载的容错保持一致 */
  private async fetchBatchRetry(ctx: { items: Video[]; seen: Set<string> }, gen: number, scene: RecommendScene = 'scroll'): Promise<Video[] | null> {
    for (let attempt = 0; ; attempt++) {
      try { return await this.fetchBatch(ctx, scene); } catch (err) {
        if (attempt >= 2 || disconnected(err)) throw err;
        await new Promise((r) => window.setTimeout(r, 800 * (attempt + 1)));
        if (gen !== this.gen) return null;
      }
    }
  }

  /** 过滤、去重后把卡片追加到目标节点；返回实际渲染的条数 */
  private appendCards(list: Video[], ctx: { items: Video[]; seen: Set<string> }, into: ParentNode): number {
    let added = 0;
    for (const v of list) {
      if (ctx.seen.has(v.bvid)) continue;
      ctx.seen.add(v.bvid);
      ctx.items.push(v);
      if (!this.filter.allows(targetOfVideo(v))) continue;
      into.append(this.cardFor(v, ctx.items.length - 1));
      added++;
    }
    return added;
  }

  private async load(attempt = 0, emptyPages = 0, repeats = 0): Promise<void> {
    if (!this.feedActive()) return;
    if (this.batchOn()) return this.loadFirstBatch(attempt);
    if (this.loading || this.done || this.fillRetry) return;
    this.loading = true;
    const gen = this.gen;
    const sk = repeats && this.grid.childElementCount ? document.createDocumentFragment() : skeleton(this.grid.children.length ? 4 : 12);
    const skNodes = [...sk.childNodes];
    this.grid.append(sk);
    this.status.replaceChildren();
    let added = 0, newItems = 0;
    try {
      if (this.tab === 'live') {
        const { signal } = this.recommendationRequest;
        const [{ mountHomeLive }, rooms] = await Promise.all([import('./home-live'), followingLive(signal)]);
        if (signal.aborted || gen !== this.gen) return;
        this.live = mountHomeLive(this.grid, this.status, rooms, this.filter,
          () => this.settings.liveHoverPreview && this.feedActive(), signal);
        this.done = true;
        return;
      }
      const list = await this.fetchBatch();
      if (gen !== this.gen) return;
      // 关键词也要能命中视频标签：先把这批视频的标签取回来（没有关键词时立即返回）
      await this.filter.prepare(list.map((v) => v.bvid));
      if (gen !== this.gen) return;
      skNodes.forEach((n) => (n as Element).remove());
      const before = this.items.length;
      added = this.appendCards(list, { items: this.items, seen: this.seen }, this.grid);
      newItems = this.items.length - before;
      this.grid.style.minHeight = '';
      if (this.done) this.status.replaceChildren(h('span', {}, '没有更多了'));
    } catch (err) {
      if (gen !== this.gen || this.recommendationRequest.signal.aborted) return;
      skNodes.forEach((n) => (n as Element).remove());
      if (this.offerReload(err, true)) return;
      // 推荐接口偶发风控 / 超时：先静默重试两次，再给出重试按钮
      if (this.tab !== 'live' && attempt < 2) { this.loading = false; window.setTimeout(() => { if (gen === this.gen) this.load(attempt + 1, emptyPages); }, 800 * (attempt + 1)); return; }
      this.grid.style.minHeight = '';
      this.status.replaceChildren(h('span', {}, `加载失败：${(err as Error).message}`), h('button', { class: 'ghost small', type: 'button', onclick: () => this.load() }, '重试'));
      return;
    } finally {
      if (gen === this.gen) this.loading = false;
    }
    if (gen !== this.gen || this.done) return;
    // 关注动态有有效的下一页游标时，连续跳过最多三个空页。
    const emptyFollowing = this.tab === 'following' && added === 0;
    if (emptyFollowing && emptyPages < 3) {
      void this.load(0, emptyPages + 1);
    } else if (!emptyFollowing && newItems > 0 && added < 6 && attempt < 4) {
      void this.load(attempt + 1, added > 0 ? 0 : emptyPages);
    } else {
      if (added === 0) {
        // 推荐连续返回重复内容时，间隔递增至 4.5 秒。有新内容后恢复正常补页。
        const duplicate = this.tab === 'rcmd' && newItems === 0;
        this.fillRetry = window.setTimeout(() => {
          if (gen !== this.gen) return;
          this.fillRetry = 0;
          this.fillIfShort(duplicate ? Math.min(repeats + 1, 2) : 0);
        }, duplicate ? 1500 * (repeats + 1) : 1500);
      } else requestAnimationFrame(() => this.fillIfShort());
    }
  }
}

/** 杂志刊号式的眉标：一年中的第几天 */
function issueNo(): string {
  const d = new Date(), y = new Date(d.getFullYear(), 0, 0);
  return `NO. ${String(Math.floor((d.getTime() - y.getTime()) / 864e5)).padStart(3, '0')}`;
}

function todayLabel(): string {
  const d = new Date();
  const w = '日一二三四五六'[d.getDay()];
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · 周${w}`;
}
