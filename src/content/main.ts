/**
 * 入口脚本（document_start 注入所有 B 站页面）：只做路由判断、读设置、注册字体、足迹心跳、
 * 先藏原版 / 拦原版脚本。各页面的界面代码按路由从 dist/pages/*.js 动态 import（和 flux.js 同一套做法），
 * 不再把整站代码塞进一个 447KB 的 content.js。
 */
import { loadSettings, onSettingsChange, redesignEnabled, type Settings } from '../shared/settings';
import { decimalId } from '../shared/json';
import { startTracking } from './footprint/beat';
import { injectFonts } from './fonts';
import { muteNative, setGuard, guardEnabled } from './native-guard';
import watchCss from './watch.css?inline';
import pagesCss from './pages.css?inline';
import detailCss from './detail.css?inline';
import liveCss from './live.css?inline';
import globalCss from './global.css?inline';
import { setUiEffects, setUserReducedMotion } from './motion';
import { startNativeFilter } from './native-filter';
import { installAppNavigation } from './navigation';
import { setSponsorSkip } from './sponsor-skip';
import { applyAppearance } from './appearance';
import { guardWatchSearchKeys } from './watch-search-keys';
import { detailKind, isFeed, isFestival, isHistory, isHome, isLive, isLiveHome, isMessage, isPage, isSearch, isSpaceAppPath, isWatch, offByUrl, redesignPage, spaceMatch, type SkinKind } from './routes';

// Firefox：内容脚本自带的 fetch 以扩展身份发请求，B 站接口收不到登录 cookie（一直显示未登录）。
// Firefox 另给了页面身份的 content.fetch，B 站自家域名的请求改走它；其他域名（天气等）照旧。Chrome 没有 content，不受影响。
const ffPage = (globalThis as { content?: { fetch?: typeof fetch } }).content;
if (typeof ffPage?.fetch === 'function') {
  const extFetch = globalThis.fetch.bind(globalThis);
  const pageFetch = ffPage.fetch.bind(ffPage);
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    return /^https:\/\/([\w-]+\.)*(bilibili\.com|hdslb\.com|biliapi\.net)\//.test(url) ? pageFetch(input, init) : extFetch(input, init);
  };
}

type Pages = {
  home: typeof import('./pages/home');
  watch: typeof import('./pages/watch');
  space: typeof import('./pages/space');
  message: typeof import('./pages/message');
  history: typeof import('./pages/history');
  feed: typeof import('./pages/feed');
  detail: typeof import('./pages/detail');
  'space-hooks': typeof import('./pages/space-hooks');
  'danmaku-jump': typeof import('./pages/danmaku-jump');
  'danmaku-airborne': typeof import('./pages/danmaku-airborne');
  'channel-carousel': typeof import('./pages/channel-carousel');
  'search-exact': typeof import('./pages/search-exact');
  'live-sc': typeof import('./pages/live-sc');
};
async function retryStartup<T>(
  run: (attempt: number) => Promise<T>,
  delays: readonly number[],
  transient: (error: unknown) => boolean,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await run(attempt); }
    catch (error) {
      if (attempt >= delays.length || !chrome.runtime?.id || !transient(error)) throw error;
      await new Promise<void>(resolve => setTimeout(resolve, delays[attempt]));
    }
  }
}

/** 按需加载页面模块；content script 不能是 ES module，但可以动态 import 扩展里的 ES 模块 */
const load = <K extends keyof Pages>(name: K): Promise<Pages[K]> => retryStartup(
  (attempt) => {
    // A failed fetch can be cached in the document's module map.
    const retry = attempt ? `?retry=${attempt}` : '';
    return import(/* @vite-ignore */ chrome.runtime.getURL(`pages/${name}.js${retry}`));
  },
  [120, 300],
  error => error instanceof TypeError && /fetch|load|network|timed?\s*out|timeout/i.test(error.message),
);
let bootSettings: Promise<Settings> | null = null;
let settingsReload = false;
function startupSettings(): Promise<Settings> {
  if (!bootSettings) {
    const pending = retryStartup(loadSettings, [100, 250], error => !/extension context invalidated/i.test(String(error)));
    bootSettings = pending;
    void pending.catch(() => { if (bootSettings === pending) bootSettings = null; });
  }
  return bootSettings;
}

// 保留 body 自身处于可渲染状态，只隐藏原站子节点并放行 [popover]/扩展浮层（兼容 Gesturefy / Vimium 等第三方扩展）。
// 同时让 html 保持可滚动并隐藏滚动条，配合接管页 scroll-bridge 让 Vimium j/k/d/u/gg/G 正常滚动。
const HIDE_CSS = [
  'html{background:#111!important;overflow-x:hidden!important;overflow-y:auto!important;scrollbar-width:none!important}',
  'html::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}',
  'body{margin:0!important;padding:0!important;height:auto!important;min-height:0!important;background:transparent!important;overflow:visible!important}',
  'body>:not([popover]):not([data-margin-ext]):not(canvas):not([id*="vimium" i]):not([class*="vimium" i]):not([id*="gesturefy" i]):not([class*="gesturefy" i]):not([id*="crxmouse" i]):not([class*="crxmouse" i]):not([id*="smartup" i]):not([class*="smartup" i]):not([id*="surfingkeys" i]):not([class*="surfingkeys" i]){display:none!important}',
  '@media (prefers-color-scheme: light){html{background:#f5f4f1!important}}',
].join('');

/** 文档级全局 CSS：过滤标记、广告规则、减少动画；和换皮 CSS 分开注入 */
const GLOBAL_CSS_ID = 'margin-global-css';
function mountGlobalCss(): void {
  if (document.getElementById(GLOBAL_CSS_ID)) return;
  const st = document.createElement('style');
  st.id = GLOBAL_CSS_ID;
  st.textContent = globalCss;
  document.documentElement.append(st);
}

let jumps: Pages['danmaku-jump'] | null = null;
let jumpsGeneration = 0;
let airborne: Pages['danmaku-airborne'] | null = null;
let airborneGeneration = 0;

/** 设置开关映射到文档级 class；HTML 只负责命中 CSS，具体逻辑在各自组件里 */
function applyGlobalUi(s: Settings): void {
  const active = s.enabled && !sessionStorage.getItem('margin:off') && !offByUrl();
  applyAppearance(s,active && redesignOn(s));
  installAppNavigation(active);
  setSponsorSkip(active && s.sponsorSkip);
  const jumpEnabled = active && s.danmakuJump;
  const generation = ++jumpsGeneration;
  if (jumps) jumps.setDanmakuJump(jumpEnabled);
  else if (jumpEnabled && (isWatch() || isFestival())) {
    load('danmaku-jump').then(module => {
      jumps = module;
      if (generation === jumpsGeneration) module.setDanmakuJump(true);
    }).catch(error => console.error('[MARGIN] 弹幕建议加载失败', error));
  }
  const airborneEnabled = active && s.danmakuAirborne;
  const airGeneration = ++airborneGeneration;
  if (airborne) airborne.setDanmakuAirborne(airborneEnabled);
  else if (airborneEnabled && location.hostname === 'www.bilibili.com') {
    load('danmaku-airborne').then(module => {
      airborne = module;
      if (airGeneration === airborneGeneration) module.setDanmakuAirborne(true);
    }).catch(error => console.error('[MARGIN] 弹幕空降加载失败', error));
  }
  document.documentElement.classList.toggle('margin-ads-hide', s.enabled && s.hideAds);
  setUserReducedMotion(s.enabled && s.reduceMotion);
  setUiEffects(!active || s.uiEffects);
}
/** document_start 时先把原页面藏起来，避免闪一下原版 */
function hideOriginal(): HTMLStyleElement {
  const hide = document.createElement('style');
  hide.id = 'margin-hide';
  hide.textContent = HIDE_CSS;
  document.documentElement.append(hide);
  return hide;
}

// 页面识别谓词（isHome / isWatch / detailKind / redesignPage …）统一在 routes.ts
const redesignOn = (s: Settings) => redesignEnabled(s, redesignPage());

/**
 * 播放页 / 搜索页等换皮页面的全局样式。入口脚本里同步挂上（用 localStorage 里上次设置的镜像判断开没开），
 * 不等页面模块加载，避免先闪一下原版。
 */
const SKIN_KEY = `margin:skin:${redesignPage() ?? 'other'}`;
function skinMirror(): string | null { try { return localStorage.getItem(SKIN_KEY); } catch { return null; } }
function setSkinMirror(v: string): void { try { if (skinMirror() !== v) localStorage.setItem(SKIN_KEY, v); } catch { /* 隐私模式 */ } }
function previewHd(width: number, tab: string | null): void {
  const de = document.documentElement;
  const enabled = [360, 400, 440].includes(width) && innerWidth >= 1024;
  if (enabled) de.dataset.marginHdPreview = /^#(?:reply\d+|comment)/i.test(location.hash) || tab !== 'recommend' ? 'comments' : 'recommend';
  else delete de.dataset.marginHdPreview;
  if (enabled) de.style.setProperty('--m-hd-width', width + 'px');
  else de.style.removeProperty('--m-hd-width');
}
function rememberHd(settings: Settings): void {
  try {
    if (settings.enabled && settings.watchHdLayout) {
      localStorage.setItem('margin:hd-width', String(settings.watchHdWidth));
      localStorage.setItem('margin:hd-tab', settings.watchHdTab);
    } else {
      localStorage.removeItem('margin:hd-width');
      localStorage.removeItem('margin:hd-tab');
    }
  } catch { /* Storage can be disabled. */ }
}
function skinStyle(kind: SkinKind | 'live-home', theme: string): HTMLStyleElement {
  const de = document.documentElement;
  if (kind !== 'festival') de.classList.add('margin-skin');
  de.classList.add(`margin-${kind}`);
  de.classList.toggle('margin-vote', kind === 'page' && /^\/vote\/h5\/(?:index\/?)?$/.test(location.pathname));
  const dk = kind === 'page' ? detailKind() : null;
  if (dk) { de.classList.add('margin-detail'); de.dataset.marginDetail = dk; }
  de.dataset.marginTheme = theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;
  let st = document.getElementById('margin-watch-css') as HTMLStyleElement | null;
  if (!st) {
    st = document.createElement('style');
    st.id = 'margin-watch-css';
    st.textContent = watchCss + '\n' + pagesCss + '\n' + detailCss + '\n' + liveCss;
    de.append(st);
  }
  return st;
}
function unskin(kind: SkinKind | 'live-home'): void {
  const de = document.documentElement;
  document.getElementById('margin-watch-css')?.remove();
  de.classList.remove('margin-skin', `margin-${kind}`, 'margin-has-bg', 'margin-detail', 'margin-detail-narrow', 'margin-vote', 'margin-watch-compact', 'margin-watch-header-hidden', 'margin-watch-hd-active', 'margin-search-focus');
  delete de.dataset.marginTheme;
  delete de.dataset.marginDetail;
  delete de.dataset.marginHdTab;
  delete de.dataset.marginHdPreview;
  de.style.removeProperty('--m-hd-width');
}

/** 直播首页保留原生导航和布局，只同步主题样式，无需加载播放页界面模块。 */
async function startLiveHome(): Promise<void> {
  if (sessionStorage.getItem('margin:off') || offByUrl()) { backPill(); return; }
  const mirror = skinMirror();
  if (mirror !== '0') skinStyle('live-home', mirror || 'auto');
  let settings = await startupSettings().catch(error => { unskin('live-home'); throw error; });
  const apply = (next: Settings) => {
    settings = next;
    const on = redesignOn(settings);
    setSkinMirror(on ? settings.theme : '0');
    if (on) skinStyle('live-home', settings.theme);
    else unskin('live-home');
  };
  apply(settings);
  onSettingsChange(apply);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (settings.theme === 'auto') apply(settings);
  });
}

async function startWatch(kind: SkinKind = 'watch'): Promise<void> {
  if (sessionStorage.getItem('margin:off') || offByUrl()) { backPill(); return; }
  const mirror = skinMirror();
  // 首次访问还没有镜像，先按默认主题挂上圆角；读到关闭设置后立即撤回。
  if (mirror !== '0') {
    skinStyle(kind, mirror || 'auto');
    if (kind === 'watch') {
      try { previewHd(Number(localStorage.getItem('margin:hd-width')), localStorage.getItem('margin:hd-tab')); } catch { /* No cached layout. */ }
    }
  }
  const settings = await startupSettings().catch(error => { unskin(kind); throw error; });
  if (settingsReload) { unskin(kind); return; }
  // 屏蔽词在原生页面独立生效；即使关闭了「其他页面重设计」，只开过滤也能用
  if (settings.enabled && kind !== 'live' && kind !== 'festival') startNativeFilter(kind, settings);
  const on = redesignOn(settings);
  setSkinMirror(on ? settings.theme : '0');
  if (!on) { unskin(kind); return; }
  if (kind === 'search') {
    const controller = new AbortController();
    const stop = () => controller.abort();
    const unsubscribe = onSettingsChange(next => { if (!redesignOn(next)) stop(); });
    controller.signal.addEventListener('abort', unsubscribe, { once: true });
    document.addEventListener('margin:page-dispose', stop, { once: true, signal: controller.signal });
    load('search-exact').then(m => m.mountSearchExact(controller.signal)).catch(e => console.error('[MARGIN] 搜索试用加载失败', e));
  }
  skinStyle(kind, settings.theme);
  if (kind === 'live') {
    const lifetime = new AbortController();
    const { signal } = lifetime;
    document.addEventListener('margin:page-dispose', () => lifetime.abort(), { once: true, signal });
    load('live-sc').then(m => { if (!settingsReload && !signal.aborted) m.mountLiveSc(signal); })
      .catch(error => console.error('[MARGIN] 本场 SC 回看加载失败', error));
  }
  if (kind === 'watch') {
    rememberHd(settings);
    previewHd(settings.watchHdLayout ? settings.watchHdWidth : 0, settings.watchHdTab);
  }
  const skin = await guarded('watch', async () => {
    const m = await load('watch');
    const current = await startupSettings();
    return settingsReload || !redesignOn(current) ? null : new m.WatchSkin(current, kind);
  }, () => unskin(kind));
  if (!skin) return;
  // 详情页：右侧作者栏 / 目录 / 操作区按需加载；出错只影响侧栏，换皮照常
  const dk = kind === 'page' ? detailKind() : null;
  if (dk) {
    load('detail').then((m) => m.mountDetail(dk, skin.filter)).catch((e) => {
      console.error('[MARGIN] 详情页侧栏加载失败：', e);
      document.getElementById('margin-aside')?.remove();
      document.documentElement.classList.add('margin-detail-narrow');
    });
  }
  if (kind === 'page' && location.hostname === 'space.bilibili.com') spaceNative();
  if (kind === 'page' && /^\/c\//.test(location.pathname)) {
    load('channel-carousel').then(m => m.mountChannelCarousel()).catch(e => console.error('[MARGIN] 分区轮播加载失败', e));
  }
  onSettingsChange((next, prev) => {
    if (kind === 'watch') rememberHd(next);
    if (redesignOn(next) === redesignOn(prev)) skin.update(next);
  });
}

/**
 * 空间页里映间没接管的子页（收藏夹、追番、关注/粉丝、设置…）用 B 站原生页面 + 映间配色（v0.50.1，GitHub #30）。
 * 原生空间是单页应用：在这里点「主页 / 动态 / 投稿」只改地址不刷新，映间的空间页就挂不上，要刷新才有样式。
 * 地址一变成映间接管的空间路径就整页跳转。Chrome 用 Navigation API，Firefox 没有，退回到地址轮询（只比字符串，很便宜）。
 */
function spaceNative(): void {
  document.documentElement.classList.add('margin-space-native');
  // 原生空间子页：拦截收藏夹 / 历史 / 稍后再看的入口，改成开映间抽屉（#52 后续）
  load('space-hooks').then((mod) => mod.installSpaceHooks()).catch(() => { /* 抽屉可缺省 */ });
  let last = location.href;
  const check = (href: string) => {
    if (href === last) return;
    last = href;
    const u = new URL(href, location.href);
    if (isSpaceAppPath(u)) location.assign(u.href);
  };
  const nav = (window as unknown as { navigation?: EventTarget }).navigation;
  if (nav) nav.addEventListener('navigatesuccess', () => check(location.href));
  else setInterval(() => check(location.href), 400);
  addEventListener('popstate', () => check(location.href));
}

/**
 * 点了「原版」之后这一页是 B 站原版，左下角留一个小按钮可以切回映间（v0.47.2，GitHub #6：回去之后没按钮切回来）。
 * 只在用户手动切回原版时出现；?margin=off 的链接不显示。
 */
function backPill(): void {
  const manual = sessionStorage.getItem('margin:off') === '1';
  sessionStorage.removeItem('margin:off');
  if (!manual || window.top !== window) return;
  const put = () => {
    if (document.getElementById('margin-back')) return;
    const b = document.createElement('button');
    b.id = 'margin-back';
    b.type = 'button';
    b.textContent = '回到映间';
    b.title = '刚才切回了 B 站原版，点这里换回映间';
    b.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:10000;height:32px;padding:0 14px;border:0;border-radius:16px;'
      + 'background:#17181a;color:#fff;font:500 13px/32px system-ui,"PingFang SC","Microsoft YaHei",sans-serif;cursor:pointer;'
      + 'box-shadow:0 0 0 1px rgb(255 255 255/.12),0 4px 12px rgb(0 0 0/.18);opacity:.88;transition:opacity .15s';
    b.onmouseenter = () => { b.style.opacity = '1'; };
    b.onmouseleave = () => { b.style.opacity = '.88'; };
    b.onclick = () => location.reload();
    document.body.append(b);
  };
  if (document.body) put(); else addEventListener('DOMContentLoaded', put, { once: true });
}

/** 键盘导航模式：按 Tab 后在映间的 Shadow DOM 宿主上标记 data-kbd，指针一按就撤销；样式里用 :host([data-kbd]) 给输入框外层画聚焦环 */
function trackKeyboard(): void {
  const hosts = () => ['margin-root', 'margin-watch-top'].map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
  addEventListener('keydown', (e) => { if (e.key === 'Tab') hosts().forEach((x) => { if (!('kbd' in x.dataset)) x.dataset.kbd = ''; }); }, true);
  addEventListener('pointerdown', () => hosts().forEach((x) => { if ('kbd' in x.dataset) delete x.dataset.kbd; }), true);
}

async function start(): Promise<void> {
  mountGlobalCss();
  // hideAds 默认开启：先在 document_start 挂上，避免等异步设置时闪一下广告
  if (!offByUrl() && !sessionStorage.getItem('margin:off')) document.documentElement.classList.add('margin-ads-hide');
  injectFonts();
  trackKeyboard();
  startTracking(); // 足迹在所有 B 站页面记录，不只首页
  if (isWatch()) {
    guardWatchSearchKeys();
    return startWatch();
  }
  const sm = spaceMatch();
  const spaceUid = decimalId(sm?.[1]);
  // 空间页的投稿接口依赖原版脚本写的指纹 cookie，不拦会 412
  if (sm && spaceUid && spaceUid !== '0') {
    const path = sm[2]?.replace(/^upload\//, '');
    const tab = path === 'dynamic' ? 'dynamic' : path === 'article' || path === 'opus' ? 'article' : path === 'audio' ? 'audio' : path === 'favlist' ? 'favorites' : new URLSearchParams(location.search).get('margin_tab') === 'collections' ? 'collections' : 'video';
    return takeover(load('space'), (m, st) => new m.SpaceApp(st, spaceUid, tab), false);
  }
  if (isMessage()) return takeover(load('message'), (m, st) => new m.MessageApp(st));
  if (isHistory()) return takeover(load('history'), (m, st) => new m.HistoryApp(st));
  if (isFeed()) return takeover(load('feed'), (m, st) => new m.FeedApp(st));
  if (isSearch()) return startWatch('search');
  if (isLiveHome()) return startLiveHome();
  if (isLive()) return startWatch('live');
  if (isFestival()) {
    guardWatchSearchKeys();
    return startWatch('festival');
  }
  if (!isHome() && isPage()) return startWatch('page');
  if (!isHome()) return;
  if (sessionStorage.getItem('margin:off') || offByUrl()) { backPill(); return; }
  // Hide the original page as early as possible to avoid a flash.
  const hide = hideOriginal();
  const unmute = muteNative();
  const mod = load('home');
  mod.catch(() => {});

  const settings = await startupSettings().catch(error => {
    unmute();
    restoreNative(hide, guardEnabled());
    throw error;
  });
  if (settingsReload) { unmute(); return; }
  setSkinMirror(redesignOn(settings) ? settings.theme : '0');
  if (!redesignOn(settings)) { hide.remove(); unmute(); return disabledAfterMute(); }
  setGuard(true);

  const app = await guarded('home', () => mod.then((m) => {
    if (settingsReload) return null;
    const a = new m.MarginApp(settings);
    document.documentElement.append(a.host);
    return a;
  }), () => restoreNative(hide, guardEnabled()));
  if (!app) return;

  onSettingsChange((next, prev) => {
    if (redesignOn(next) === redesignOn(prev)) app.update(next);
  });
}

/** 接管式页面：先藏原版，再挂映间页面；设置里关掉「其他页面重设计」就保留原版 */
async function takeover<M>(mod: Promise<M>, make: (m: M, s: Settings) => { shell: { host: HTMLElement }; update(s: Settings): void }, mute = true): Promise<void> {
  mod.catch(() => {});
  if (sessionStorage.getItem('margin:off') || offByUrl()) { backPill(); return; }
  const hide = hideOriginal();
  const unmute = mute ? muteNative() : () => {};
  const settings = await startupSettings().catch(error => {
    unmute();
    restoreNative(hide, mute && guardEnabled());
    throw error;
  });
  if (settingsReload) { unmute(); return; }
  setSkinMirror(redesignOn(settings) ? settings.theme : '0');
  if (!redesignOn(settings)) { hide.remove(); unmute(); return mute ? disabledAfterMute() : undefined; }
  if (mute) setGuard(true);
  const name = location.hostname.split('.')[0] + location.pathname;
  const page = await guarded(name, () => mod.then((m) => {
    if (settingsReload) return null;
    const p = make(m, settings);
    document.documentElement.append(p.shell.host);
    return p;
  }), () => restoreNative(hide, mute && guardEnabled()));
  if (!page) return;
  onSettingsChange((next, prev) => {
    if (redesignOn(next) === redesignOn(prev)) page.update(next);
  });
}

/**
 * 页面模块加载或挂载出错时：记日志、拆掉映间注入的界面，把这一页还给 B 站原版，而不是留一张空白页。
 * 调试钩子：localStorage['margin:test-throw'] 写页面名（home / watch / www/account/history …）时故意抛错，冒烟测试用。
 */
async function guarded<T>(name: string, mount: () => Promise<T>, restore: () => void): Promise<T | null> {
  try {
    let t: string | null = null;
    try { t = localStorage.getItem('margin:test-throw'); } catch { /* ignore */ }
    if (t && name.startsWith(t)) throw new Error(`margin:test-throw ${name}`);
    return await mount();
  } catch (e) {
    console.error('[MARGIN] 页面模块挂载失败，这一页回到 B 站原版：', name, e);
    document.dispatchEvent(new Event('margin:page-dispose'));
    for (const id of ['margin-root', 'margin-watch-top', 'margin-bg', 'margin-scroll-spacer']) document.getElementById(id)?.remove();
    try { restore(); } catch { /* ignore */ }
    return null;
  }
}

/** 撤掉遮罩；原版脚本已经被拦掉的话只能刷新一次（只这一次加载不接管），让原版完整加载 */
function restoreNative(hide: HTMLStyleElement, muted: boolean): void {
  hide.remove();
  document.documentElement.style.removeProperty('background');
  // 挂载失败时连全局过滤/减少动画状态一起撤掉，真正回到原版
  document.documentElement.classList.remove('margin-ads-hide', 'margin-reduce', 'margin-ui-still');
  document.getElementById('margin-global-css')?.remove();
  if (!muted) return;
  sessionStorage.setItem('margin:off', 'err');
  location.reload();
}

/** 映间被关掉但原版脚本已被拦：记下来，刷新一次让原版完整加载 */
function disabledAfterMute(): void {
  if (!guardEnabled()) return;
  setGuard(false);
  location.reload();
}

/**
 * 字体（v0.46 标题字体；v0.47 加自定义正文字体、数字等宽开关）：在 html 上设继承变量，
 * 首页 / 接管页（Shadow DOM）和换皮页的 --sans / --mono / --serif 都先读它们。
 */
const SANS = '"Geist", "Margin Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
function applyFont(s: Settings): void {
  const de = document.documentElement;
  const on = redesignOn(s);
  const safeFont = on && s.bodyFont ? s.bodyFont.replace(/["\\;{}<>]/g, '').trim() : '';
  const custom = safeFont ? `"${safeFont}", ` : '';
  const sans = custom + SANS;
  const set = (k: string, v: string | null) => { if (v) de.style.setProperty(k, v); else de.style.removeProperty(k); };
  set('--margin-sans', custom ? sans : null);
  set('--margin-title', on && s.titleFont === 'sans' ? sans : null);
  set('--margin-mono', on && !s.monoNum ? sans : null);
  // 连播方式扩展：页面主环境的连播脚本只读这个开关，官方配置一次都不写（v0.61）
  try {
    const ext = s.enabled && s.autoplayExt === true ? '1' : '0';
    if (localStorage.getItem('margin:autoplay-ext') !== ext) localStorage.setItem('margin:autoplay-ext', ext);
    if (de.getAttribute('data-margin-autoplay-ext') !== ext) {
      de.setAttribute('data-margin-autoplay-ext', ext);
      de.dispatchEvent(new CustomEvent('margin:autoplay-ext', { bubbles: true, detail: ext }));
    }
  } catch { /* 隐私模式 */ }
  set('--margin-zoom', on && s.zoom !== 100 ? String(s.zoom / 100) : null);
  const radiusScale = on && s.radius !== 100 ? String(s.radius / 100) : '';
  if (de.style.getPropertyValue('--margin-rk') !== radiusScale) {
    set('--margin-rk', radiusScale);
    document.dispatchEvent(new Event('margin:radius'));
  }
  set('--margin-player-rk', on && !s.playerCorners ? '0' : null);
  de.toggleAttribute('data-margin-comment-opacity', on && s.commentOpacity >= 0);
  set('--margin-comment-opacity', on && s.commentOpacity >= 0 ? s.commentOpacity + '%' : null);
  set('--margin-cfs', on && s.commentSize !== 14 ? `${s.commentSize}px` : null);
  set('--margin-dfs', on && s.dynamicSize !== 16 ? `${s.dynamicSize}px` : null);
  de.classList.toggle('margin-player-square', on && !s.playerCorners);
  de.classList.toggle('margin-rtx-compat', on && s.rtxCompat);
}
// Hand off only a confirmed node. Either world may run first at document_start.
function connectCdn(): (settings: Settings) => void {
  if (location.hostname !== 'www.bilibili.com' || !/^\/(?:video|bangumi\/play|list|festival|cheese\/play)\//.test(location.pathname)) return () => {};
  let channel: EventTarget | null = null;
  let host = '', frozen = false, revision = 0;
  const send = () => channel?.dispatchEvent(new CustomEvent('margin:cdn', { detail: host }));
  document.addEventListener('margin:cdn-connect', event => {
    channel = (event as MouseEvent).relatedTarget;
    event.preventDefault();
    send();
  }, { once: true });
  document.dispatchEvent(new Event('margin:cdn-ready'));
  const update = (s: Settings) => {
    if (frozen) return;
    revision++;
    host = redesignOn(s) ? s.cdn : '';
    send();
  };
  const suspend = () => { frozen = true; revision++; host = ''; send(); };
  addEventListener('pagehide', suspend);
  document.addEventListener('margin:page-dispose', suspend, { once: true });
  addEventListener('pageshow', event => {
    if (!event.persisted) return;
    frozen = false;
    const current = ++revision;
    loadSettings().then(s => { if (revision === current) update(s); }).catch(() => {});
  });
  return update;
}
if (!offByUrl() && !sessionStorage.getItem('margin:off')) {
  const mirrorCdn = connectCdn();
  const initial = startupSettings();
  initial.then((s) => {
    if (bootSettings !== initial) return;
    mirrorCdn(s); applyFont(s); applyGlobalUi(s);
  }).catch(() => {});
  onSettingsChange((n, p) => {
    bootSettings = Promise.resolve(n);
    mirrorCdn(n);
    if (redesignOn(n) !== redesignOn(p)) {
      setSkinMirror(redesignOn(n) ? n.theme : '0'); setGuard(redesignOn(n));
      if (!settingsReload) {
        settingsReload = true;
        document.dispatchEvent(new Event('margin:page-dispose'));
        location.reload();
      }
      return;
    }
    applyFont(n); applyGlobalUi(n);
  });
}

/**
 * 扩展冲突提示（v0.47，评论区：Edge 上只有搜索页生效）：BewlyBewly 之类的整站重做扩展也在 document_start 接管页面，
 * 两个一起开会互相盖掉 / 互相拦脚本。检测到就在页面顶端提示一次，可以关掉不再提示。
 */
const CONFLICTS: [string, () => boolean][] = [
  ['BewlyBewly', () => !!document.getElementById('bewly') || document.documentElement.classList.contains('bewly-design')],
];
function checkConflicts(): void {
  if (window.top !== window) return;
  const KEY = 'margin:conflict-ok';
  const run = () => {
    const hit = CONFLICTS.filter(([, f]) => { try { return f(); } catch { return false; } }).map(([n]) => n);
    if (!hit.length) return;
    try { if (localStorage.getItem(KEY) === hit.join(',')) return; } catch { /* ignore */ }
    console.warn('[MARGIN] 检测到同类扩展：', hit.join('、'));
    const bar = document.createElement('div');
    bar.setAttribute('role', 'alert');
    bar.style.cssText = 'position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:2147483647;display:flex;gap:12px;align-items:center;max-width:min(640px,calc(100vw - 32px));padding:12px 16px;border-radius:14px;background:#17181a;color:#fff;font:13px/1.5 system-ui,"Microsoft YaHei",sans-serif;box-shadow:0 8px 32px rgb(0 0 0/.28)';
    const text = document.createElement('span');
    text.textContent = `检测到 ${hit.join('、')} 也在改 B 站页面，和映间同时开启会互相覆盖，部分页面会显示成原版。请在浏览器扩展管理里停用其中一个。`;
    const close = document.createElement('button');
    close.type = 'button'; close.textContent = '知道了';
    close.style.cssText = 'flex:none;border:0;border-radius:99em;padding:6px 12px;background:#fff;color:#17181a;font:inherit;cursor:pointer';
    close.onclick = () => { try { localStorage.setItem(KEY, hit.join(',')); } catch { /* ignore */ } bar.remove(); };
    bar.append(text, close);
    document.documentElement.append(bar);
  };
  const later = () => setTimeout(run, 2500);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', later, { once: true }); else later();
}
if (!offByUrl()) checkConflicts();

// The original editor is opened by the detail page's own menu, not a standalone URL.
if (window.top === window && detailKind() === 'dyn' && offByUrl() && location.hash === '#margin-edit') {
  history.replaceState(history.state, '', location.pathname + location.search);
  const selector = '#app > .content > .card > .bili-dyn-item > .bili-dyn-item__main > .bili-dyn-item__header .bili-dyn-more';
  let opened: Element | null = null;
  const observer = new MutationObserver(showEditor);
  function showEditor() {
    const menu = document.querySelector(selector);
    if (!menu) return;
    const edit = Array.from(menu.querySelectorAll<HTMLElement>('.bili-cascader-options__item-label')).find(el => /^(编辑|编辑动态)$/.test(el.textContent?.trim() || ''));
    if (edit) { observer.disconnect(); edit.click(); return; }
    const trigger = menu.querySelector('.bili-dyn-more__btn');
    if (trigger && opened !== trigger) { opened = trigger; trigger.dispatchEvent(new MouseEvent('mouseenter')); }
  }
  observer.observe(document.documentElement, { subtree: true, childList: true });
  showEditor();
  setTimeout(() => observer.disconnect(), 8000);
}

start().catch((e) => console.error("[MARGIN]", e));
