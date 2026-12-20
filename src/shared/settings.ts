/**
 * Settings model and read/write: defaults, validation, change subscription; shared by the content script and popup, with changes synced via storage and broadcast.
 */
import { BATCH_DEFAULT, clampBatchSize } from './batch';
import { isGlassPreset, type GlassPreset } from './glass';
import { clampWallpaperBlur, clampWallpaperRate, isWallpaperFit, isWallpaperRotate, type WallpaperFit, type WallpaperRotate } from './wallpaper';

export type Theme = 'auto' | 'light' | 'dark';
export type ClassicSource = 'follow' | 'like' | 'coin' | 'fav';
export const CLASSIC_SOURCES: readonly ClassicSource[] = ['follow', 'like', 'coin', 'fav'];

export function normalizeClassicSources(value: unknown): ClassicSource[] {
  const active = Array.isArray(value) ? CLASSIC_SOURCES.filter(source => value.includes(source)) : [];
  return active.length ? active : [...CLASSIC_SOURCES];
}

export const REDESIGN_PAGES = ['home', 'feed', 'live', 'watch'] as const;
export type RedesignPage = typeof REDESIGN_PAGES[number];
export const REDESIGN_LABELS: Record<RedesignPage, string> = { home: '首页', feed: '动态', live: '直播', watch: '播放页' };
export type ShaderId = 'aurora' | 'silk' | 'mesh' | 'grain' | 'ice' | 'veil' | 'smoke' | 'neuro' | 'flow' | 'rays' | 'blend' | 'flux' | 'gate';
export type BgMode = 'random' | 'fixed' | 'image' | 'wallpaper' | 'off';
export type VideoProgressMode = 'floating' | 'docked';

/** 首页可以隐藏的部件（v0.43）：首页顶部的搜索框、日期栏、换一批按钮，以及卡片上的各项信息 */
export type HomeBit = 'search' | 'date' | 'refresh' | 'author' | 'views' | 'danmaku' | 'ago' | 'dur' | 'reason' | 'modalPlay';
export const HOME_BITS: HomeBit[] = ['search', 'date', 'refresh', 'author', 'views', 'danmaku', 'ago', 'dur', 'reason', 'modalPlay'];

/** 首页可排序的板块（v0.47）：搜索区、足迹+天气、分类栏、视频流、页脚 */
export type HomeSection = 'hero' | 'dash' | 'toolbar' | 'feed' | 'footer';
export const HOME_SECTIONS: HomeSection[] = ['hero', 'dash', 'toolbar', 'feed', 'footer'];
export const HOME_SECTION_NAMES: Record<HomeSection, string> = {
  hero: '搜索区',
  dash: '足迹与天气',
  toolbar: '分类栏',
  feed: '视频列表',
  footer: '页脚',
};

/**
 * 更新提醒的检查周期（小时）：0 = 不检查。默认关闭。
 * Chrome 的 alarms 最短 30 分钟，这里最小给到 1 小时，避免频繁打扰和触发 GitHub 限流。
 */
export const UPDATE_INTERVALS = [0, 1, 6, 12, 24, 72, 168] as const;
export const UPDATE_INTERVAL_DEFAULT = 0;

export interface Filters {
  /** 标题关键词；写成 /正则/ 时按正则匹配 */
  keywords: string[];
  /** UP 主昵称或 MID */
  ups: string[];
  minViews: number;
  /** 秒 */
  minDuration: number;
}

export interface Background {
  mode: BgMode;
  shader: ShaderId;
  /** 0–1 */
  intensity: number;
  /** 随机模式只在这些里面挑（v0.48，评论区 K-aloy：有些样式太花，想禁掉一部分）；空 = 全部 */
  pool?: ShaderId[];
  /** 当前动态壁纸 ID（存储在扩展源 IndexedDB）；空串表示自动取壁纸库首张 */
  wallpaperId?: string;
  /** 背景模糊度（px）：0–24，作用于动态壁纸与自定义图片 */
  blur?: number;
  /** 动态壁纸画面适配：cover 铺满裁切 / contain 完整显示 */
  fit?: WallpaperFit;
  /** 动态壁纸播放倍速：0.5 / 0.75 / 1 / 1.25 / 1.5 */
  rate?: number;
  /** 多壁纸轮播策略：off 关闭 / visit 每次进页随机 / 5m / 15m / 30m */
  rotate?: WallpaperRotate;
}

export interface Settings {
  enabled: boolean;
  theme: Theme;
  accent: 'classic' | 'blue' | 'pink' | 'wallpaper';
  glass: 'soft' | 'liquid' | 'flat';
  /** 液态玻璃光学预设（仅 glass === 'liquid' 时生效）：Apple 极清 / 强折射棱镜 / 轻磨砂水滴 */
  glassPreset: GlassPreset;
  hoverPreview: boolean;
  /** 重新设计视频播放页（保留 B 站原生播放器与评论） */
  watch: boolean;
  /** 单独保留原站外观的页面；空列表保持原有行为。 */
  pageOff: RedesignPage[];
  /** 首页开场动画（每次打开浏览器后首次进入首页播放一次） */
  intro: boolean;
  /** YouTube 风格首页（可选，默认关）：只借布局结构，配色和主题不变；只影响首页 */
  /** 首页顶部「B 站足迹」热力图（关掉只是不显示，后台照样记录） */
  footprint: boolean;
  /** 首页顶部天气卡（关掉就不请求天气和定位） */
  weather: boolean;
  /** 可选的天气、社区跳过与更新查询需要主动允许。 */
  privacyExternal: boolean;
  /** 更新提醒的检查周期（小时）：0 = 不检查，默认关闭。 */
  updateInterval: number;
  /** 最近搜索只保存在扩展存储，最多 8 条、保留 30 天。 */
  searchHistory: boolean;
  /** 点收藏夹直接展开全部视频（关掉时先扇形弹出最近 4 个） */
  favDirect: boolean;
  favColumns: 2 | 3 | 4;
  /** 播放页打开后自动进入网页全屏 */
  autoWeb: boolean;
  /** 网页全屏时可以往下滚动看评论（播放器跟着滚走） */
  webScroll: boolean;
  /** 播放页右下角的视频 / 合集进度悬浮窗（默认关闭，只读取当前播放位置） */
  videoProgress: boolean;
  /** 进度卡片呈现方式：右下角悬浮，或固定在右侧栏（有选集时贴在选集上方） */
  videoProgressMode: VideoProgressMode;
  /** 播放页向下滚动时自动隐藏固定顶栏，上滚或移到顶部边缘时恢复（#258） */
  watchHeaderHide: boolean;
  /** 播放页 HD 分栏布局：左栏大屏播放、右栏独立滚动查看评论或推荐 */
  watchHdLayout: boolean;
  /** HD 分栏右侧栏宽度（px）：360 / 400 / 440 */
  watchHdWidth: 360 | 400 | 440;
  /** HD 分栏右侧默认显示：评论 / 相关推荐 */
  watchHdTab: 'comments' | 'recommend';
  headerStatic: boolean;
  /** v0.49：播放页 X / C 减速加速 0.1×、Z 在当前倍速与 1× 之间切换（B 站评论建议） */
  speedKeys: boolean;
  /** v0.49：楼中楼按回复关系缩进成对话树（参考 BewlyCat，B 站评论建议） */
  replyTree: boolean;
  /** 首页每行几个视频：0 = 按窗口宽度自动，4 / 5 = 固定 */
  cols: 0 | 4 | 5 | 6;
  homeDefaultTab: 'rcmd' | 'popular' | 'following' | 'classic' | 'live';
  homeTextSize: 14 | 15 | 16 | 18;
  liveHoverPreview: boolean;
  classicSources: ClassicSource[];
  homeWidth: 'current' | 'compact' | 'fluid';
  /** 点击当前分类标签刷新列表 */
  tabRefresh: boolean;
  /** 推荐批次导航：每次「换一批」只加载一页，按每批视频数切窗，底部左右箭头翻批 */
  batchNav: boolean;
  /** 每批视频数 */
  batchSize: number;
  /** 按网格列数显示两行 */
  batchAutoSize: boolean;
  /** 批次条中间的刷新按钮；关闭后只剩左右箭头 */
  batchRefresh: boolean;
  /** 每次加载或换一批后预载下一轮；关闭则到末批点右箭头才请求 */
  batchPrefetch: boolean;
  /** 首页隐藏的部件；空 = 全部显示 */
  homeHide: HomeBit[];
  /** 标题字体（v0.46，B 站评论建议）：衬线 = 宋体系，无衬线 = 黑体系 */
  titleFont: 'serif' | 'sans';
  /** 数字、时间、UID 这些小字用等宽字体（v0.47，评论区：关掉宋体和 mono 少点 AI 味）；关掉后跟正文字体一致 */
  monoNum: boolean;
  /** 顶栏入口（v0.47.1，评论区：想隐藏分区、大会员这些、调顺序）：隐藏的入口名；B 站入口的顺序 */
  headHide: string[];
  headOrder: string[];
  headLabels: boolean;
  courseEnabled: boolean;
  feedLayout: 'classic' | 'sidebar';
  /** 动态正文字号（px，#272）：14 / 16 默认 / 18 / 20 */
  dynamicSize: 14 | 16 | 18 | 20;
  /** 动态页自动刷新：停在顶部时发现新动态自动刷新（关闭时仅显示顶部新动态提示胶囊） */
  feedAutoRefresh: boolean;
  /** 内容缩放（v0.47.1，评论区：字有点小）：首页和接管页正文区整体放大，100 / 110 / 120 */
  zoom: 100 | 110 | 120;
  /** Ctrl+K 打开命令面板（v0.47.2，评论区：和浏览器 / 其他扩展的 Ctrl+K 冲突时可以关掉，/ 键仍可用） */
  cmdK: boolean;
  /** 视频 CDN 节点（v0.47.2，评论区：想像 bilisail 那样选节点）：'' = B 站默认 */
  cdn: string;
  /** 自定义正文字体（v0.47）：填本机已装的字体名，比如「微软雅黑」「HarmonyOS Sans SC」；空 = 映间默认 */
  bodyFont: string;
  /** 账号卡片可以拖拽甩动（v0.46）：关掉后卡片固定挂着，只能点击翻面 */
  idDrag: boolean;
  /** 动态页左侧关注列表，顶部头像条独立保留 */
  feedFollowList: boolean;
  /** 低配设备减少动画（v0.47）：暂停背景/天气/悬停动画并压缩过渡 */
  reduceMotion: boolean;
  /** 控件动画；独立于背景和天气的动态效果 */
  uiEffects: boolean;
  /** 搜索框展开成命令面板的动画速度（%）：50–200，100 = 默认 */
  paletteSpeed: number;
  searchStyle: 'classic' | 'new';
  /** 隐藏热搜：关闭搜索框热搜轮播、搜索面板热搜词与动态页右侧热搜榜 */
  hideHotSearch: boolean;
  /** 有 B 站播放器时自动进入宽屏（v0.47），番剧、列表等页面同样生效 */
  wide: boolean;
  /** 播放器独立圆角，关闭时不影响页面卡片 */
  playerCorners: boolean;
  videoGlow: boolean;
  hideEndRecs: boolean;
  /** RTX 视频增强直通兼容：关闭播放器圆角裁剪与叠加层滤镜，确保视频直通 Windows DirectComposition 硬件叠加层 */
  rtxCompat: boolean;
  /** 播放页 SDR 转 HDR 增强（默认关闭，可用播放器 HDR 按钮或 Alt+H 一键开关） */
  hdrEnhance: boolean;
  /** SDR 转 HDR 增强强度 */
  hdrStrength: 'soft' | 'standard' | 'vivid';
  /** 连播方式扩展：按合集/分P/番剧/推荐分别控制连播；默认关闭，开启后才接管 */
  autoplayExt: boolean;
  /** 隐藏广告与推广（v0.47），默认开启；只做展示层过滤 */
  hideAds: boolean;
  /** 自动跳过视频中明确标注的广告章节，默认关闭。 */
  sponsorSkip: boolean;
  /** 弹幕中的空降时间建议，默认关闭；用户点击后跳转，可撤销 */
  danmakuJump: boolean;
  /** 默认关闭，点击带时间点的弹幕跳转，可撤销；只在本机解析 */
  danmakuAirborne: boolean;
  /** 顶栏消息和动态的未读轮询与角标 */
  msgRemind: boolean;
  /** 顶栏动态悬停菜单仅显示视频，默认显示全部动态。 */
  dynamicVideoOnly: boolean;
  /** 首页板块顺序（v0.47） */
  homeOrder: HomeSection[];
  /** App 推荐流（v0.48 实验，默认关）：首页「推荐」改走手机 App 的推荐接口，扫码授权后与手机同一套个性化推荐 */
  appFeed: boolean;
  /** X 式重排（v0.48 实验，默认关）：按本机算的偏好给推荐重新排序，混入关注新稿，看过的不再出现 */
  rerank: boolean;
  /** 圆角强度（v0.50，B 站评论建议）：0 直角 / 50 小 / 100 默认 / 150 大；构建时所有 px 圆角乘 --margin-rk */
  radius: 0 | 50 | 100 | 150;
  /** 评论正文字号（v0.50，B 站评论：评论字太小）：14 默认 / 15 / 16 / 17 */
  commentSize: 14 | 15 | 16 | 17;
  commentOpacity: number; // -1 follows the active surface, 0–100 sets the background only
  /** 顶栏图标悬停展开文字（v0.50，B 站评论：想要悬停不展开）；关掉后只在点选时展开 */
  headHover: boolean;
  filters: Filters;
  bg: Background;
}

/** 保留用户顺序，去掉不认识的项，再把缺失的板块按默认顺序补回末尾 */
export function normalizeHomeOrder(value: unknown): HomeSection[] {
  const out: HomeSection[] = [];
  const add = (v: unknown) => {
    if (typeof v !== 'string') return;
    const s = v as HomeSection;
    if (HOME_SECTIONS.includes(s) && !out.includes(s)) out.push(s);
  };
  if (Array.isArray(value)) value.forEach(add);
  HOME_SECTIONS.forEach(add);
  return out;
}

export const DEFAULTS: Settings = {
  enabled: true,
  theme: 'auto',
  accent: 'classic',
  glass: 'soft',
  glassPreset: 'clear',
  hoverPreview: true,
  watch: true,
  pageOff: [],
  intro: true,
  footprint: true,
  weather: true,
  privacyExternal: false,
  updateInterval: UPDATE_INTERVAL_DEFAULT,
  searchHistory: false,
  favDirect: true,
  favColumns: 3,
  autoWeb: false,
  webScroll: true,
  videoProgress: false,
  videoProgressMode: 'floating',
  watchHeaderHide: false,
  watchHdLayout: false,
  watchHdWidth: 400,
  watchHdTab: 'comments',
  headerStatic: false,
  speedKeys: true,
  replyTree: true,
  cols: 0,
  homeDefaultTab: 'rcmd',
  homeTextSize: 14,
  liveHoverPreview: false,
  classicSources: [...CLASSIC_SOURCES],
  homeWidth: 'current',
  tabRefresh: false,
  batchNav: false,
  batchSize: BATCH_DEFAULT,
  batchAutoSize: true,
  batchRefresh: true,
  batchPrefetch: false,
  homeHide: [],
  titleFont: 'serif',
  monoNum: true,
  headHide: [],
  headOrder: [],
  courseEnabled: false,
  headLabels: false,
  feedLayout: 'classic',
  dynamicSize: 16,
  feedAutoRefresh: false,
  zoom: 100,
  cmdK: true,
  cdn: '',
  bodyFont: '',
  idDrag: false,
  feedFollowList: true,
  reduceMotion: false,
  uiEffects: true,
  paletteSpeed: 100,
  searchStyle: 'classic',
  hideHotSearch: false,
  wide: false,
  playerCorners: true,
  videoGlow: false,
  hideEndRecs: false,
  rtxCompat: false,
  hdrEnhance: false,
  hdrStrength: 'standard',
  autoplayExt: false,
  hideAds: true,
  sponsorSkip: false,
  danmakuJump: false,
  danmakuAirborne: false,
  msgRemind: true,
  dynamicVideoOnly: false,
  homeOrder: [...HOME_SECTIONS],
  appFeed: false,
  rerank: false,
  radius: 100,
  commentSize: 14,
  commentOpacity: -1,
  headHover: true,
  filters: { keywords: [], ups: [], minViews: 0, minDuration: 0 },
  bg: { mode: 'random', shader: 'aurora', intensity: 0.6, wallpaperId: '', blur: 0, fit: 'cover', rate: 1, rotate: 'off' },
};

/** 字体名只留字母、数字、中日韩文字、空格和 - _ .，最长 64 个字：会拼进 CSS font-family，不能带引号分号 */
export function cleanFont(v: unknown): string {
  return typeof v === 'string' ? v.replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 64) : '';
}

/** 命令面板动画速度（%）限定在 50–200，超出范围或不是数字时回默认 100 */
function normalizeCommentOpacity(v: unknown): number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100 ? v : -1;
}

export function clampPaletteSpeed(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(200, Math.max(50, Math.round(v))) : 100;
}

/** 只接受 bilivideo / akamaized / hdslb 的主机名，防止把视频流导到别处 */
export function cleanHost(v: unknown): string {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.(bilivideo\.com|bilivideo\.cn|akamaized\.net)$/.test(s) ? s : '';
}

function strList(v: unknown): string[] {
  return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length <= 16))].slice(0, 20) : [];
}

/** 设置在 chrome.storage.local 里的键；其他模块一律 import，不要手写字面量 */
export const SETTINGS_KEY = 'margin:settings';
export const BG_IMAGE_KEY = 'margin:bg-image';

function merge(raw: (Partial<Settings> & { autoUpdate?: unknown; palette?: unknown }) | undefined): Settings {
  const { autoUpdate: _legacy, palette: _palette, ...r } = raw ?? {};
  return {
    ...DEFAULTS,
    ...r,
    pageOff: Array.isArray(r.pageOff) ? REDESIGN_PAGES.filter(p => r.pageOff!.includes(p)) : [],
    filters: { ...DEFAULTS.filters, ...(r.filters ?? {}) },
    bg: {
      ...DEFAULTS.bg,
      ...(r.bg ?? {}),
      wallpaperId: typeof r.bg?.wallpaperId === 'string' ? r.bg.wallpaperId.slice(0, 120) : '',
      blur: clampWallpaperBlur(r.bg?.blur),
      fit: isWallpaperFit(r.bg?.fit) ? r.bg.fit : 'cover',
      rate: clampWallpaperRate(r.bg?.rate),
      rotate: isWallpaperRotate(r.bg?.rotate) ? r.bg.rotate : 'off',
    },
    homeHide: Array.isArray(r.homeHide) ? HOME_BITS.filter((b) => r.homeHide!.includes(b)) : [],
    titleFont: r.titleFont === 'sans' ? 'sans' : 'serif',
    theme: r.theme === 'light' || r.theme === 'dark' ? r.theme : 'auto',
    accent: r.accent === 'blue' || r.accent === 'pink' || r.accent === 'wallpaper' ? r.accent : 'classic',
    glass: r.glass === 'liquid' || r.glass === 'flat' ? r.glass : 'soft',
    glassPreset: isGlassPreset(r.glassPreset) ? r.glassPreset : 'clear',
    favColumns: r.favColumns === 2 || r.favColumns === 4 ? r.favColumns : 3,
    monoNum: r.monoNum !== false,
    headHide: strList(r.headHide),
    headOrder: strList(r.headOrder),
    headLabels: r.headLabels === true,
    courseEnabled: r.courseEnabled === true,
    feedLayout: r.feedLayout === 'sidebar' ? 'sidebar' : 'classic',
    dynamicSize: r.dynamicSize === 14 || r.dynamicSize === 18 || r.dynamicSize === 20 ? r.dynamicSize : 16,
    feedAutoRefresh: r.feedAutoRefresh === true,
    zoom: r.zoom === 110 || r.zoom === 120 ? r.zoom : 100,
    homeDefaultTab: r.homeDefaultTab === 'popular' || r.homeDefaultTab === 'following' || r.homeDefaultTab === 'classic' || r.homeDefaultTab === 'live' ? r.homeDefaultTab : 'rcmd',
    homeTextSize: r.homeTextSize === 15 || r.homeTextSize === 16 || r.homeTextSize === 18 ? r.homeTextSize : 14,
    liveHoverPreview: r.liveHoverPreview === true,
    classicSources: normalizeClassicSources(r.classicSources),
    homeWidth: r.homeWidth === 'compact' || r.homeWidth === 'fluid' ? r.homeWidth : 'current',
    tabRefresh: r.tabRefresh === true,
    batchNav: r.batchNav === true,
    batchSize: clampBatchSize(r.batchSize),
    batchAutoSize: typeof r.batchAutoSize === 'boolean' ? r.batchAutoSize : clampBatchSize(r.batchSize) === BATCH_DEFAULT,
    batchRefresh: r.batchRefresh !== false,
    batchPrefetch: r.batchPrefetch === true,
    cmdK: r.cmdK !== false,
    cdn: cleanHost(r.cdn),
    bodyFont: cleanFont(r.bodyFont),
    idDrag: r.idDrag === true,
    feedFollowList: r.feedFollowList !== false,
    reduceMotion: r.reduceMotion === true,
    uiEffects: r.uiEffects !== false,
    paletteSpeed: clampPaletteSpeed(r.paletteSpeed),
    searchStyle: r.searchStyle === 'new' ? 'new' : 'classic',
    hideHotSearch: r.hideHotSearch === true,
    wide: r.wide === true,
    watchHeaderHide: r.watchHeaderHide === true,
    videoProgress: r.videoProgress === true,
    videoProgressMode: r.videoProgressMode === 'docked' ? 'docked' : 'floating',
    watchHdLayout: r.watchHdLayout === true,
    watchHdWidth: r.watchHdWidth === 360 || r.watchHdWidth === 440 ? r.watchHdWidth : 400,
    watchHdTab: r.watchHdTab === 'recommend' ? 'recommend' : 'comments',
    headerStatic: r.headerStatic === true,
    playerCorners: r.playerCorners !== false,
    videoGlow: r.videoGlow === true,
    hideEndRecs: r.hideEndRecs === true,
    rtxCompat: r.rtxCompat === true,
    hdrEnhance: r.hdrEnhance === true,
    hdrStrength: r.hdrStrength === 'soft' || r.hdrStrength === 'vivid' ? r.hdrStrength : 'standard',
    autoplayExt: r.autoplayExt === true,
    hideAds: r.hideAds !== false,
    sponsorSkip: r.sponsorSkip === true,
    privacyExternal: r.privacyExternal === true,
    updateInterval: typeof r.updateInterval === 'number' && (UPDATE_INTERVALS as readonly number[]).includes(r.updateInterval) ? r.updateInterval : UPDATE_INTERVAL_DEFAULT,
    searchHistory: r.searchHistory === true,
    danmakuJump: r.danmakuJump === true,
    danmakuAirborne: r.danmakuAirborne === true,
    msgRemind: r.msgRemind !== false,
    dynamicVideoOnly: r.dynamicVideoOnly === true,
    homeOrder: normalizeHomeOrder(r.homeOrder),
    appFeed: r.appFeed === true,
    rerank: r.rerank === true,
    radius: r.radius === 0 || r.radius === 50 || r.radius === 150 ? r.radius : 100,
    commentOpacity: normalizeCommentOpacity(r.commentOpacity),
    commentSize: r.commentSize === 15 || r.commentSize === 16 || r.commentSize === 17 ? r.commentSize : 14,
    headHover: r.headHover !== false,
  };
}

export async function loadSettings(): Promise<Settings> {
  const r = await chrome.storage.local.get(SETTINGS_KEY);
  return merge(r[SETTINGS_KEY] as Partial<Settings> | undefined);
}

export function redesignEnabled(s: Settings, page?: RedesignPage): boolean {
  return s.enabled && (page === 'home' || s.watch) && (!page || !s.pageOff.includes(page));
}

type SettingsPatch = Omit<Partial<Settings>, 'filters' | 'bg'> & { filters?: Partial<Filters>; bg?: Partial<Background> };
export type SettingsWrite = { margin: 'settings'; patch: SettingsPatch; replace?: boolean | 'defaults' };
type Membership = { included: boolean } & (
  | { key: 'pageOff'; item: RedesignPage }
  | { key: 'homeHide'; item: HomeBit }
  | { key: 'classicSources'; item: ClassicSource }
  | { key: 'headHide'; item: string }
);
export type SettingsMembershipWrite = { margin: 'settings'; membership: Membership };

function membershipPatch(current: Settings, { key, item, included }: Membership): SettingsPatch {
  const allowed: readonly string[] | undefined = key === 'pageOff' ? REDESIGN_PAGES : key === 'homeHide' ? HOME_BITS
    : key === 'classicSources' ? CLASSIC_SOURCES : undefined;
  if (typeof included !== 'boolean' || typeof item !== 'string' ||
    (allowed ? !allowed.includes(item) : key !== 'headHide' || !item || item.length > 16)) {
    throw new Error('设置选项无效');
  }
  const selected: readonly string[] = current[key];
  const next = included ? [...selected, item] : selected.filter(value => value !== item);
  if (key === 'classicSources' && !next.length) throw new Error('至少保留一种回顾来源');
  return { [key]: next };
}

let writes: Promise<void> = Promise.resolve();
export function writeSettings(message: SettingsWrite | SettingsMembershipWrite): Promise<Settings> {
  const write = writes.then(async () => {
    const current = 'replace' in message && message.replace ? DEFAULTS : await loadSettings();
    const patch = 'membership' in message ? membershipPatch(current, message.membership) : message.patch;
    const next = merge({ ...current, ...patch, filters: { ...current.filters, ...patch.filters }, bg: { ...current.bg, ...patch.bg } });
    // 在同一写入队列内读取最新开关，不让其他标签的重置触发历史清理。
    if ('replace' in message && message.replace === 'defaults') next.searchHistory = (await loadSettings()).searchHistory;
    await chrome.storage.local.set({ [SETTINGS_KEY]: next });
    return next;
  });
  writes = write.then(() => {}, () => {});
  return write;
}

async function submitSettings(message: SettingsWrite | SettingsMembershipWrite): Promise<Settings> {
  // All live tabs and the popup share the worker's FIFO. Storage-only callers share the local FIFO.
  if (!chrome.runtime?.sendMessage) return writeSettings(message);
  const reply = await chrome.runtime.sendMessage(message);
  if (!reply?.settings) throw new Error('设置保存失败');
  return reply.settings;
}
export function saveSettings(patch: SettingsPatch): Promise<Settings> {
  return submitSettings({ margin: 'settings', patch });
}

/** Apply a single checkbox's intent to the latest list in the background FIFO. */
export function setSettingsMembership(membership: Membership): Promise<Settings> {
  return submitSettings({ margin: 'settings', membership });
}

export function onSettingsChange(cb: (s: Settings, prev: Settings) => void): () => void {
  const listener: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (changes, area) => {
    if (area !== 'local' || !changes[SETTINGS_KEY]) return;
    cb(merge(changes[SETTINGS_KEY].newValue as Partial<Settings>), merge(changes[SETTINGS_KEY].oldValue as Partial<Settings>));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

/**
 * 校验导入的设置：只取认识的字段、类型不对的丢掉，其余用默认值补齐。整体不是对象时返回 null。
 */
export function sanitizeSettings(raw: unknown): Settings | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const out: Partial<Settings> = {};
  const pageOff = r.pageOff;
  if (Array.isArray(pageOff)) out.pageOff = REDESIGN_PAGES.filter(p => pageOff.includes(p));
  if (typeof r.privacyExternal === 'boolean') out.privacyExternal = r.privacyExternal;
  if ((UPDATE_INTERVALS as readonly number[]).includes(r.updateInterval as number)) out.updateInterval = r.updateInterval as number;
  if (typeof r.searchHistory === 'boolean') out.searchHistory = r.searchHistory;
  if (r.accent === 'classic' || r.accent === 'blue' || r.accent === 'pink' || r.accent === 'wallpaper') out.accent = r.accent;
  if (r.glass === 'soft' || r.glass === 'liquid' || r.glass === 'flat') out.glass = r.glass;
  if (isGlassPreset(r.glassPreset)) out.glassPreset = r.glassPreset;
  if (typeof r.uiEffects === 'boolean') out.uiEffects = r.uiEffects;
  if (typeof r.dynamicVideoOnly === 'boolean') out.dynamicVideoOnly = r.dynamicVideoOnly;
  if (r.favColumns === 2 || r.favColumns === 3 || r.favColumns === 4) out.favColumns = r.favColumns;
  const bool = (k: 'enabled' | 'hoverPreview' | 'watch' | 'intro' | 'footprint' | 'weather' | 'favDirect' | 'autoWeb' | 'webScroll' | 'videoProgress' | 'watchHeaderHide' | 'watchHdLayout' | 'headerStatic' | 'speedKeys' | 'replyTree' | 'idDrag' | 'monoNum' | 'reduceMotion' | 'wide' | 'hideAds' | 'sponsorSkip' | 'danmakuJump' | 'danmakuAirborne' | 'msgRemind' | 'appFeed' | 'rerank' | 'headHover' | 'tabRefresh') => { if (typeof r[k] === 'boolean') out[k] = r[k] as boolean; };
  bool('sponsorSkip'); bool('danmakuJump');
  bool('danmakuAirborne');
  bool('headerStatic');
  bool('watchHdLayout');
  if (r.watchHdWidth === 360 || r.watchHdWidth === 400 || r.watchHdWidth === 440) out.watchHdWidth = r.watchHdWidth;
  if (r.watchHdTab === 'comments' || r.watchHdTab === 'recommend') out.watchHdTab = r.watchHdTab;
  bool('enabled'); bool('hoverPreview'); bool('watch'); bool('intro'); bool('footprint'); bool('weather'); bool('favDirect'); bool('autoWeb'); bool('webScroll'); bool('watchHeaderHide'); bool('speedKeys'); bool('replyTree'); bool('idDrag'); bool('monoNum');
  bool('videoProgress');
  bool('reduceMotion'); bool('wide'); bool('hideAds'); bool('msgRemind'); bool('appFeed'); bool('rerank'); bool('headHover'); bool('tabRefresh');
  if (r.radius === 0 || r.radius === 50 || r.radius === 100 || r.radius === 150) out.radius = r.radius;
  if (r.commentOpacity !== undefined) out.commentOpacity = normalizeCommentOpacity(r.commentOpacity);
  if (r.commentSize === 14 || r.commentSize === 15 || r.commentSize === 16 || r.commentSize === 17) out.commentSize = r.commentSize;
  if (typeof r.bodyFont === 'string') out.bodyFont = cleanFont(r.bodyFont);
  if (Array.isArray(r.headHide)) out.headHide = strList(r.headHide);
  if (Array.isArray(r.headOrder)) out.headOrder = strList(r.headOrder);
  if (typeof r.headLabels === 'boolean') out.headLabels = r.headLabels;
  if (typeof r.courseEnabled === 'boolean') out.courseEnabled = r.courseEnabled;
  if (r.videoProgressMode === 'floating' || r.videoProgressMode === 'docked') out.videoProgressMode = r.videoProgressMode;
  if (r.feedLayout === 'classic' || r.feedLayout === 'sidebar') out.feedLayout = r.feedLayout;
  if (r.dynamicSize === 14 || r.dynamicSize === 16 || r.dynamicSize === 18 || r.dynamicSize === 20) out.dynamicSize = r.dynamicSize;
  if (typeof r.feedAutoRefresh === 'boolean') out.feedAutoRefresh = r.feedAutoRefresh;
  if (typeof r.cmdK === 'boolean') out.cmdK = r.cmdK;
  if (typeof r.cdn === 'string') out.cdn = cleanHost(r.cdn);
  if (r.zoom === 100 || r.zoom === 110 || r.zoom === 120) out.zoom = r.zoom;
  if (r.titleFont === 'serif' || r.titleFont === 'sans') out.titleFont = r.titleFont;
  if (r.cols === 0 || r.cols === 4 || r.cols === 5 || r.cols === 6) out.cols = r.cols;
  if (r.homeDefaultTab === 'rcmd' || r.homeDefaultTab === 'popular' || r.homeDefaultTab === 'following' || r.homeDefaultTab === 'classic' || r.homeDefaultTab === 'live') out.homeDefaultTab = r.homeDefaultTab;
  if (r.homeTextSize === 14 || r.homeTextSize === 15 || r.homeTextSize === 16 || r.homeTextSize === 18) out.homeTextSize = r.homeTextSize;
  if (typeof r.liveHoverPreview === 'boolean') out.liveHoverPreview = r.liveHoverPreview;
  out.classicSources = normalizeClassicSources(r.classicSources);
  if (r.homeWidth === 'current' || r.homeWidth === 'compact' || r.homeWidth === 'fluid') out.homeWidth = r.homeWidth;
  if (typeof r.playerCorners === 'boolean') out.playerCorners = r.playerCorners;
  if (typeof r.videoGlow === 'boolean') out.videoGlow = r.videoGlow;
  if (typeof r.hideEndRecs === 'boolean') out.hideEndRecs = r.hideEndRecs;
  if (typeof r.rtxCompat === 'boolean') out.rtxCompat = r.rtxCompat;
  if (typeof r.hdrEnhance === 'boolean') out.hdrEnhance = r.hdrEnhance;
  if (r.hdrStrength === 'soft' || r.hdrStrength === 'standard' || r.hdrStrength === 'vivid') out.hdrStrength = r.hdrStrength;
  if (typeof r.autoplayExt === 'boolean') out.autoplayExt = r.autoplayExt;
  if (typeof r.feedFollowList === 'boolean') out.feedFollowList = r.feedFollowList;
  if (typeof r.paletteSpeed === 'number') out.paletteSpeed = clampPaletteSpeed(r.paletteSpeed);
  if (r.searchStyle === 'classic' || r.searchStyle === 'new') out.searchStyle = r.searchStyle;
  if (typeof r.hideHotSearch === 'boolean') out.hideHotSearch = r.hideHotSearch;
  if (typeof r.batchNav === 'boolean') out.batchNav = r.batchNav;
  if (typeof r.batchRefresh === 'boolean') out.batchRefresh = r.batchRefresh;
  if (typeof r.batchPrefetch === 'boolean') out.batchPrefetch = r.batchPrefetch;
  if (typeof r.batchAutoSize === 'boolean') out.batchAutoSize = r.batchAutoSize;
  if (typeof r.batchSize === 'number') out.batchSize = clampBatchSize(r.batchSize);
  if (Array.isArray(r.homeHide)) out.homeHide = HOME_BITS.filter((b) => (r.homeHide as unknown[]).includes(b));
  if (Array.isArray(r.homeOrder)) out.homeOrder = normalizeHomeOrder(r.homeOrder);
  if (r.theme === 'auto' || r.theme === 'light' || r.theme === 'dark') out.theme = r.theme;
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length <= 200).slice(0, 500) : undefined);
  const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : undefined);
  const f = (r.filters && typeof r.filters === 'object' ? r.filters : {}) as Record<string, unknown>;
  out.filters = { ...DEFAULTS.filters };
  out.filters.keywords = strs(f.keywords) ?? DEFAULTS.filters.keywords;
  out.filters.ups = strs(f.ups) ?? DEFAULTS.filters.ups;
  out.filters.minViews = num(f.minViews, 1e10) ?? DEFAULTS.filters.minViews;
  out.filters.minDuration = num(f.minDuration, 86400) ?? DEFAULTS.filters.minDuration;
  const b = (r.bg && typeof r.bg === 'object' ? r.bg : {}) as Record<string, unknown>;
  const SHADERS: ShaderId[] = ['aurora', 'silk', 'mesh', 'grain', 'ice', 'veil', 'smoke', 'neuro', 'flow', 'rays', 'blend', 'flux', 'gate'];
  out.bg = {
    mode: (['random', 'fixed', 'image', 'wallpaper', 'off'] as BgMode[]).includes(b.mode as BgMode) ? (b.mode as BgMode) : DEFAULTS.bg.mode,
    shader: SHADERS.includes(b.shader as ShaderId) ? (b.shader as ShaderId) : DEFAULTS.bg.shader,
    intensity: num(b.intensity, 1) ?? DEFAULTS.bg.intensity,
    pool: Array.isArray(b.pool) ? SHADERS.filter((x) => (b.pool as unknown[]).includes(x)) : [],
    wallpaperId: typeof b.wallpaperId === 'string' ? b.wallpaperId.slice(0, 120) : '',
    blur: clampWallpaperBlur(b.blur),
    fit: isWallpaperFit(b.fit) ? b.fit : 'cover',
    rate: clampWallpaperRate(b.rate),
    rotate: isWallpaperRotate(b.rotate) ? b.rotate : 'off',
  };
  return merge(out);
}

export function resetSettings(): Promise<Settings> {
  return submitSettings({ margin: 'settings', patch: {}, replace: 'defaults' });
}

/** 整份替换设置（导入用） */
export async function replaceSettings(next: Settings): Promise<void> {
  await submitSettings({ margin: 'settings', patch: next, replace: true });
}
