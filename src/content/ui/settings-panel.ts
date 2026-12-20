/**
 * Settings panel: assembles all settings (master switch, page takeover, wallpaper / shaders, search, privacy, location & weather, update check, etc.) into the settings page.
 * Built only on first open; changes made while closed are synced in bulk the next time it opens.
 */
import { glassChoices, glassChoiceOf, glassPatch, type GlassChoice } from '../../shared/glass-choice';
import type { BgMode, ClassicSource, HomeBit, HomeSection, Settings, ShaderId, Theme } from '../../shared/settings';
import { BG_IMAGE_KEY, clampPaletteSpeed, cleanFont, DEFAULTS, HOME_SECTION_NAMES, REDESIGN_PAGES, REDESIGN_LABELS, normalizeHomeOrder, replaceSettings, resetSettings, sanitizeSettings, saveSettings, setSettingsMembership } from '../../shared/settings';
import { BG_WALLPAPER_SUMMARY_KEY, clampWallpaperBlur, clampWallpaperRate, WALLPAPER_RATES, type WallpaperFit, type WallpaperRotate, type WallpaperSummary } from '../../shared/wallpaper';
import { sanitizeActivity } from '../../shared/activity';
import { exportActivity, importActivity } from '../footprint/store';
import { compressImage } from '../bg/background';
import { SHADER_IDS, SHADER_NAMES } from '../bg/shaders';
import { cachedThumb, shaderThumb } from '../bg/program';
import { block, chipInput, pillToggles, rangeSlider, row, segmented, stepSlider, toast, toggle } from './controls';
import { clampBatchSize } from '../../shared/batch';
import { fmtCount, h, icon, ICONS } from '../dom';
import { createSettingsPage, setSettingsDrawerOpen, type SettingsPage } from './settings-page';
import { preferenceName, preferenceValue, resetPreferences, type Preference } from './settings-preferences';
import { COURSE_ENTRY, SEARCH_COMMAND_ENTRY, SITE_LINKS } from './header';
import { appPoll, appQr, appRemember, appRevoke, appState } from '../api/appfeed';
import { clearLoc, loadLoc, savedLoc, setLoc as setLocWithName } from '../api/weather';
import { releaseHistory } from './release-history';
import { createCityPicker } from './city-picker';
import { forgetSearch } from '../api/search-history';
import { RELEASE_LATEST, RELEASE_MIRROR, newerRelease, releaseCheckMessage, requestReleaseCheck } from '../../shared/releases';

export interface SettingsPanel { sheet: SettingsPage; sync(s: Settings): void }

/** 设置内容第一次打开时才建；关闭期间的变更等再次打开时统一同步。 */
export function createSettingsPanel(get: () => Settings, currentShader: () => ShaderId | null): SettingsPanel {
  let inner: SettingsPanel | null = null;
  let synced = '';
  const key = (s: Settings) => JSON.stringify([s, currentShader()]);
  const sync = (s: Settings) => {
    if (!inner || !sheet.isOpen()) return;
    const next = key(s);
    if (next === synced) return;
    inner.sync(s);
    synced = next;
  };
  const sheet: SettingsPage = createSettingsPage({ title: '设置', eyebrow: 'Preferences', onOpen: () => {
    if (!inner) { inner = buildSettingsPanel(sheet, get, currentShader); synced = key(get()); }
    else sync(get());
  } });
  return { sheet, sync };
}

function buildSettingsPanel(sheet: SettingsPage, get: () => Settings, currentShader: () => ShaderId | null): SettingsPanel {
  const save = (patch: Parameters<typeof saveSettings>[0]) => saveSettings(patch);
  const say = (t: string) => toast((sheet.el.closest('.app') as HTMLElement | null) ?? sheet.el, t);
  const s0 = get();
  const version = chrome.runtime.getManifest().version_name || chrome.runtime.getManifest().version;
  const enabledT = toggle(s0.enabled, '启用 MARGIN', (value) => save({ enabled: value }));
  const pages = pillToggles(REDESIGN_PAGES.map(p => [p, REDESIGN_LABELS[p]]), REDESIGN_PAGES.filter(p => !s0.pageOff.includes(p)),
    (_on, item, enabled) => setSettingsMembership({ key: 'pageOff', item, included: !enabled }));
  const externalT = toggle(s0.privacyExternal, '允许外部辅助服务', (value) => { save({ privacyExternal: value }); paintDeps(); });
  const historyT = toggle(s0.searchHistory, '保存最近搜索', (value) => save({ searchHistory: value }));
  const clearHistory = h('button', { type: 'button', class: 'ghost small', onclick: async () => {
    clearHistory.setAttribute('disabled', '');
    try {
      const result = await chrome.runtime.sendMessage({ margin: 'privacy', op: 'history-forget' });
      if (!result?.ok) throw new Error();
      forgetSearch();
      say('搜索记录已清除');
    } catch { say('清除失败，请重试'); }
    finally { clearHistory.removeAttribute('disabled'); }
  } }, '清除搜索记录');

  const theme = segmented<Theme>([['auto', '跟随系统'], ['light', '亮色'], ['dark', '暗色']], s0.theme, (v) => save({ theme: v }));
  const searchStyle = segmented<Settings['searchStyle']>([['classic', '旧版'], ['new', '新版']], s0.searchStyle, (v) => { save({ searchStyle: v }); paintDeps(); });
  const accent = segmented<Settings['accent']>([['classic','经典'],['blue','哔哩蓝'],['pink','哔哩粉'],['wallpaper','随壁纸']],s0.accent,(accent) => save({ accent }));
  const glass = segmented<GlassChoice>(glassChoices, glassChoiceOf(s0), (choice) => { save(glassPatch(choice)); paintDeps(); });
  const watch = toggle(s0.watch, '其他页面重设计', (v) => { save({ watch: v }); paintDeps(); });
  const preview = toggle(s0.hoverPreview, '悬停预览', (v) => save({ hoverPreview: v }));
  const intro = toggle(s0.intro, '开场动画', (v) => save({ intro: v }));
  const reduceM = toggle(s0.reduceMotion, '减少动画', (v) => { save({ reduceMotion: v }); paintDeps(); });
  const effects = toggle(s0.uiEffects, '控件动效', (v) => { save({ uiEffects: v }); paintDeps(); });
  const palSpeedIn = h('input', {
    type: 'number', class: 'city-in palette-speed-in', min: '50', max: '200', step: '10',
    value: String(s0.paletteSpeed), 'aria-label': '搜索框展开速度（%）', inputmode: 'numeric',
  }) as HTMLInputElement;
  const commitPalSpeed = () => {
    const n = clampPaletteSpeed(Number(palSpeedIn.value));
    palSpeedIn.value = String(n);
    if (n !== get().paletteSpeed) void save({ paletteSpeed: n });
  };
  palSpeedIn.addEventListener('change', commitPalSpeed);
  palSpeedIn.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    commitPalSpeed();
    palSpeedIn.blur();
  });
  const foot = toggle(s0.footprint, '足迹热力图', (v) => save({ footprint: v }));
  const wxT = toggle(s0.weather, '天气', (v) => save({ weather: v }));
  // v0.43 首页组件开关：存的是「隐藏了哪些」，界面上是「显示哪些」
  const hideSet = (item: HomeBit, show: boolean) => setSettingsMembership({ key: 'homeHide', item, included: !show });
  const partT = (k: HomeBit, label: string) => toggle(!s0.homeHide.includes(k), label, (v) => hideSet(k, v));
  const searchT = partT('search', '搜索框');
  const dateT = partT('date', '日期栏');
  const refreshT = partT('refresh', '换一批');
  const CARD_BITS: [HomeBit, string][] = [['author', 'UP 主'], ['views', '播放'], ['danmaku', '弹幕'], ['ago', '发布时间'], ['dur', '时长'], ['reason', '推荐理由'], ['modalPlay', '页内播放按钮']];
  const shownCard = (hide: HomeBit[]) => CARD_BITS.map(([k]) => k).filter((k) => !hide.includes(k));
  const cardBits = pillToggles<HomeBit>(CARD_BITS, shownCard(s0.homeHide), (_on, item, enabled) => hideSet(item, enabled));
  // 首页版块顺序（v0.47）：上移 / 下移，保存后 MarginApp 立即移动节点
  const orderBox = h('div', { class: 'home-order' });
  let order = normalizeHomeOrder(s0.homeOrder);
  let paintedOrder = '';
  function paintOrder() {
    const key = order.join('|');
    if (key === paintedOrder) return;
    paintedOrder = key;
    const active = (orderBox.getRootNode() as Document | ShadowRoot).activeElement as HTMLElement | null;
    const focusKey = active?.dataset.focus ?? '';
    orderBox.replaceChildren(...order.map((id, i) => {
      const name = HOME_SECTION_NAMES[id];
      const up = h('button', {
        type: 'button', class: 'home-order-btn', 'aria-label': `上移${name}`, title: '上移',
        disabled: i === 0, 'data-focus': `${id}:up`,
      }, icon(ICONS.arrowUp));
      const down = h('button', {
        type: 'button', class: 'home-order-btn', 'aria-label': `下移${name}`, title: '下移',
        disabled: i === order.length - 1, 'data-focus': `${id}:down`,
      }, icon(ICONS.arrowDown));
      up.addEventListener('click', () => move(id, -1));
      down.addEventListener('click', () => move(id, 1));
      return h('div', { class: 'home-order-row', 'data-section': id },
        h('span', { class: 'home-order-name' }, name),
        h('span', { class: 'home-order-btns' }, up, down));
    }));
    if (focusKey) orderBox.querySelector<HTMLElement>(`[data-focus="${focusKey}"]`)?.focus();
  }
  function move(id: HomeSection, dir: -1 | 1) {
    const i = order.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    order = next;
    paintOrder();
    save({ homeOrder: next });
  }
  paintOrder();
  // 天气城市（#3）：输入后列出候选，点一个就固定；「自动」回到 IP 定位
  const cityAuto = h('button', { class: 'city-auto', type: 'button' }, '自动');
  const cityPicker = createCityPicker(async place => {
    await setLocWithName(place);
    say(`天气城市：${place.name} · ${place.region}`);
  });
  cityPicker.input.placeholder = '自动定位';
  cityPicker.row.append(cityAuto);
  const paintCity = () => {
    cityPicker.cancel();
    const loc = savedLoc();
    cityPicker.input.value = loc?.manual ? loc.name : '';
    cityAuto.hidden = !loc?.manual;
  };
  cityAuto.addEventListener('click', async () => {
    try { await clearLoc(); paintCity(); say('天气改回按 IP 粗定位'); }
    catch { say('天气位置保存失败，请重试'); }
  });
  addEventListener('margin:wx-loc', paintCity);
  paintCity();
  void loadLoc().then(paintCity, () => say('天气位置读取失败，请重试'));
  const cityBox = cityPicker.el;
  const cols = segmented<string>([['0', '自动'], ['4', '4 个'], ['5', '5 个'], ['6', '6 个']], String(s0.cols), (v) => save({ cols: Number(v) as 0 | 4 | 5 | 6 }));
  const homeDefaultTab = segmented<Settings['homeDefaultTab']>([['rcmd', '推荐'], ['popular', '热门'], ['following', '关注'], ['live', '直播'], ['classic', '老片回顾']], s0.homeDefaultTab, (v) => save({ homeDefaultTab: v }));
  const homeTextSize = segmented<string>([['14', '14'], ['15', '15'], ['16', '16'], ['18', '18']], String(s0.homeTextSize), (v) => save({ homeTextSize: Number(v) as Settings['homeTextSize'] }));
  const livePreviewT = toggle(s0.liveHoverPreview, '直播悬停预览', v => save({ liveHoverPreview: v }));
  const classicSources = pillToggles<ClassicSource>([['follow', '关注的 UP'], ['like', '点赞过'], ['coin', '投币过'], ['fav', '收藏夹']], s0.classicSources, (next, item, included) => {
    if (!next.length) { classicSources.set(get().classicSources); return; }
    void setSettingsMembership({ key: 'classicSources', item, included }).catch(() => {
      classicSources.set(get().classicSources);
      say('回顾来源保存失败，请重试');
    });
  });
  const homeWidth = segmented<Settings['homeWidth']>([['current', '当前宽度'], ['compact', '居中收窄'], ['fluid', '自适应铺开']], s0.homeWidth, (v) => save({ homeWidth: v }));
  const fontS = segmented<'serif' | 'sans'>([['serif', '衬线'], ['sans', '无衬线']], s0.titleFont, (v) => save({ titleFont: v }));
  const monoT = toggle(s0.monoNum, '数字用等宽字体', (v) => save({ monoNum: v }));
  const fontIn = h('input', { type: 'text', class: 'city-in font-in', value: s0.bodyFont, placeholder: '比如 微软雅黑、HarmonyOS Sans SC', 'aria-label': '自定义字体', spellcheck: 'false' }) as HTMLInputElement;
  const fontReset = h('button', { type: 'button', class: 'ghost small' }, h('span', {}, '默认'));
  let fontT = 0;
  const saveFont = () => { clearTimeout(fontT); const v = cleanFont(fontIn.value); if (v !== get().bodyFont) { save({ bodyFont: v }); say(v ? `正文字体：${v}${document.fonts.check(`14px "${v}"`) ? '' : '（本机可能没装这个字体）'}` : '正文字体改回默认'); } };
  fontIn.addEventListener('input', () => { clearTimeout(fontT); fontT = window.setTimeout(saveFont, 700); });
  fontIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') saveFont(); });
  fontIn.addEventListener('blur', saveFont);
  fontReset.addEventListener('click', () => { fontIn.value = ''; saveFont(); });
  const fontBox = h('div', { class: 'city-box' }, h('div', { class: 'city-row' }, fontIn, fontReset));
  // 顶栏入口（v0.47.1）：每行一个开关；B 站入口可以上下调顺序
  const OWN: [string, string][] = [['收藏', ICONS.fav], ['稍后', ICONS.later], [COURSE_ENTRY.title, COURSE_ENTRY.icon], ['足迹', ICONS.heat], ['原版', ICONS.exit], ['投稿', ICONS.upload]];
  const headList = h('div', { class: 'hl', role: 'list', 'aria-label': '顶栏入口' });
  const movable = [...SITE_LINKS.map((l) => [l.title,l.icon]),...OWN.filter(([title]) => title !== '投稿')];
  const siteOrder = (st: Settings) => [...st.headOrder.filter((t) => movable.some(([label]) => label === t)),...movable.map(([label]) => label).filter((t) => !st.headOrder.includes(t))];
  let paintedHead = '';
  const paintHead = (st = get()) => {
    const key = JSON.stringify([st.headOrder, st.headHide, st.courseEnabled]);
    if (key === paintedHead) return;
    paintedHead = key;
    const active = (headList.getRootNode() as Document | ShadowRoot).activeElement as HTMLElement | null;
    const focusLabel = active && headList.contains(active) ? active.getAttribute('aria-label') : null;
    const order = siteOrder(st);
    const mkRow = (title: string, ic: string, i: number | null) => {
      const course = title === COURSE_ENTRY.title;
      const on = course ? st.courseEnabled : !st.headHide.includes(title);
      const sw = toggle(on, `顶栏显示${title}`, (v) => (course
        ? save({ courseEnabled: v })
        : setSettingsMembership({ key: 'headHide', item: title, included: !v })).then(paintHead));
      const mv = (d: number, label: string, paths: string) => {
        const b = h('button', { type: 'button', class: 'hl-mv', 'aria-label': `${title}${label}`, title: label }, icon(paths)) as HTMLButtonElement;
        if (i === null || i + d < 0 || i + d >= order.length) b.disabled = true;
        else b.onclick = () => { const o = [...order]; [o[i], o[i + d]] = [o[i + d], o[i]]; save({ headOrder: o }).then(paintHead); };
        return b;
      };
      const r = h('div', { class: 'hl-row', role: 'listitem' }, icon(ic), h('span', {}, title), i === null ? h('span') : mv(-1, '上移', ICONS.arrowUp), i === null ? h('span') : mv(1, '下移', ICONS.arrowDown), sw);
      if (!on) r.dataset.off = '';
      return r;
    };
    headList.replaceChildren(
      ...order.map((t, i) => mkRow(t, movable.find(([label]) => label === t)![1], i)),
      mkRow('投稿',ICONS.upload,null), mkRow(SEARCH_COMMAND_ENTRY, ICONS.search, null));
    if (focusLabel) [...headList.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.getAttribute('aria-label') === focusLabel && !b.disabled)?.focus({ preventScroll:true });
  };
  paintHead();
  const headReset = h('button', { type: 'button', class: 'ghost small', onclick: () => save({ headHide: [], headOrder: [], courseEnabled: DEFAULTS.courseEnabled }).then(paintHead) }, h('span', {}, '恢复默认'));
  const zoomS = segmented<string>([['100', '100%'], ['110', '110%'], ['120', '120%']], String(s0.zoom), (v) => save({ zoom: Number(v) as 100 | 110 | 120 }));
  const radS = segmented<string>([['0', '直角'], ['50', '小'], ['100', '默认'], ['150', '大']], String(s0.radius), (v) => save({ radius: Number(v) as 0 | 50 | 100 | 150 }));
  const opacityS = stepSlider([-1, ...Array.from({length: 101}, (_, i) => i)], s0.commentOpacity,
    n => n < 0 ? '默认' : n + '%', v => save({ commentOpacity: v }), '评论背景不透明度');
  const cfsS = segmented<string>([['14', '14'], ['15', '15'], ['16', '16'], ['17', '17']], String(s0.commentSize), (v) => save({ commentSize: Number(v) as 14 | 15 | 16 | 17 }));
  const hoverT = toggle(s0.headHover, '顶栏悬停指示', (v) => save({ headHover: v }));
  const labelsT = toggle(s0.headLabels, '顶栏显示文字', (v) => save({ headLabels: v }));
  const headerStaticT = toggle(s0.headerStatic, '顶栏固定在页面顶部', (v) => save({ headerStatic: v }));
  const feedLayout = segmented<Settings['feedLayout']>([['classic', '经典'], ['sidebar', '左侧关注']], s0.feedLayout, v => save({ feedLayout: v }));
  const dfsS = segmented<string>([['14', '14'], ['16', '16'], ['18', '18'], ['20', '20']], String(s0.dynamicSize), (v) => save({ dynamicSize: Number(v) as 14 | 16 | 18 | 20 }));
  const feedAutoT = toggle(s0.feedAutoRefresh, '动态自动刷新', (v) => save({ feedAutoRefresh: v }));
  const cmdKT = toggle(s0.cmdK, 'Ctrl+K 打开命令面板', (v) => save({ cmdK: v }));
  const searchCmdBtnT = toggle(!s0.headHide.includes(SEARCH_COMMAND_ENTRY), '显示搜索页命令按钮', (v) =>
    setSettingsMembership({ key: 'headHide', item: SEARCH_COMMAND_ENTRY, included: !v }).then(paintHead));
  // 视频 CDN 节点（v0.47.2）：列表 + 延迟测速；确认设置后新请求生效
  const CDNS: [string, string][] = [
    ['', 'B 站默认'],
    ['upos-sz-mirrorali.bilivideo.com', '阿里云'], ['upos-sz-mirroralib.bilivideo.com', '阿里云 B'],
    ['upos-sz-mirrorcos.bilivideo.com', '腾讯云'], ['upos-sz-mirrorcosb.bilivideo.com', '腾讯云 B'],
    ['upos-sz-mirrorhw.bilivideo.com', '华为云'], ['upos-sz-mirrorhwb.bilivideo.com', '华为云 B'],
    ['upos-sz-mirror08c.bilivideo.com', '华为云 08c'], ['upos-sz-mirrorbd.bilivideo.com', '百度云'],
    ['upos-sz-mirroraliov.bilivideo.com', '阿里云 海外'], ['upos-sz-mirrorcosov.bilivideo.com', '腾讯云 海外'],
    ['upos-hz-mirrorakam.akamaized.net', 'Akamai 海外'],
  ];
  const cdnMs = new Map<string, number>();
  const cdnList = h('div', { class: 'hl cdn', role: 'radiogroup', 'aria-label': '视频 CDN 节点' });
  let paintedCdn = '';
  const paintCdn = (st = get()) => {
    const cur = st.cdn;
    const key = JSON.stringify([cur, [...cdnMs]]);
    if (key === paintedCdn) return;
    paintedCdn = key;
    cdnList.replaceChildren(...CDNS.map(([host, name]) => {
      const ms = cdnMs.get(host);
      const b = h('button', { type: 'button', class: 'hl-row cdn-row', role: 'radio', 'aria-checked': String(cur === host), onclick: () => save({ cdn: host }).then(paintCdn) },
        h('i', { class: 'cdn-dot', 'aria-hidden': 'true' }), h('span', {}, name), h('small', { class: 'cdn-host' }, host || '自动分配'),
        h('span', { class: 'cdn-ms', 'data-q': ms === undefined ? '' : ms < 0 ? 'bad' : ms < 120 ? 'good' : ms < 300 ? 'ok' : 'bad' }, ms === undefined ? '' : ms < 0 ? '超时' : `${ms} ms`), h('span'));
      return b;
    }));
  };
  paintCdn();
  const ping = async (host: string): Promise<number> => {
    let best = Infinity;
    for (let k = 0; k < 3; k++) {
      const c = new AbortController(); const t = setTimeout(() => c.abort(), 3000);
      const t0 = performance.now();
      try { await fetch(`https://${host}/?margin-ping=${Date.now()}`, { mode: 'no-cors', cache: 'no-store', signal: c.signal, credentials: 'omit' }); best = Math.min(best, performance.now() - t0); } catch { /* 超时或拒绝 */ }
      clearTimeout(t);
    }
    return best === Infinity ? -1 : Math.round(best);
  };
  const cdnTest = h('button', { type: 'button', class: 'ghost small', onclick: async () => {
    cdnTest.setAttribute('disabled', ''); cdnTest.textContent = '测速中…';
    await Promise.all(CDNS.filter(([x]) => x).map(async ([x]) => { cdnMs.set(x, await ping(x)); paintCdn(); }));
    cdnTest.removeAttribute('disabled'); cdnTest.textContent = '重新测速';
  } }, '测速');
  const idD = toggle(s0.idDrag, '账号卡片可拖拽', (v) => save({ idDrag: v }));
  const followListT = toggle(s0.feedFollowList, '动态页关注列表', (v) => save({ feedFollowList: v }));
  const favD = toggle(s0.favDirect, '收藏夹直接展开', (v) => save({ favDirect: v }));
  const favCols = segmented<string>([['2','2 列'],['3','3 列'],['4','4 列']], String(s0.favColumns),(v) => save({ favColumns:Number(v) as 2 | 3 | 4 }));
  const wideT = toggle(s0.wide, '宽屏模式', (v) => save({ wide: v }));
  const glowT = toggle(s0.videoGlow, '视频氛围光', (v) => save({ videoGlow: v }));
  const endRecsT = toggle(s0.hideEndRecs, '隐藏片尾推荐', (v) => save({ hideEndRecs: v }));
  const cornersT = toggle(s0.playerCorners, '播放器圆角', (v) => save({ playerCorners: v }));
  const rtxCompatT = toggle(s0.rtxCompat, 'RTX 视频增强兼容', (v) => save({ rtxCompat: v }));
  const hdrEnhanceT = toggle(s0.hdrEnhance, 'SDR 转 HDR 增强', (v) => save({ hdrEnhance: v }));
  const hdrStrengthS = segmented<Settings['hdrStrength']>([['soft', '柔和'], ['standard', '标准'], ['vivid', '鲜明']], s0.hdrStrength, (v) => save({ hdrStrength: v }));
  const autoExtT = toggle(s0.autoplayExt, '连播方式扩展', (v) => save({ autoplayExt: v }));
  const autoW = toggle(s0.autoWeb, '自动网页全屏', (v) => save({ autoWeb: v }));
  const webS = toggle(s0.webScroll, '网页全屏可滚动', (v) => save({ webScroll: v }));
  const videoProgressT = toggle(s0.videoProgress, '视频进度悬浮窗', (v) => save({ videoProgress: v }));
  const videoProgressModeS = segmented<Settings['videoProgressMode']>([
    ['floating', '悬浮右下角'],
    ['docked', '固定在右侧栏'],
  ], s0.videoProgressMode, (v) => save({ videoProgressMode: v }));
  const watchHeaderHideT = toggle(s0.watchHeaderHide, '顶栏下滚自动隐藏', (v) => save({ watchHeaderHide: v }));
  const watchHdLayoutT = toggle(s0.watchHdLayout, 'HD 分栏布局', (v) => save({ watchHdLayout: v }));
  const watchHdWidthS = segmented<string>([['360', '360px'], ['400', '400px'], ['440', '440px']], String(s0.watchHdWidth), (v) => save({ watchHdWidth: Number(v) as Settings['watchHdWidth'] }));
  const watchHdTabS = segmented<Settings['watchHdTab']>([['comments', '评论'], ['recommend', '相关推荐']], s0.watchHdTab, (v) => save({ watchHdTab: v }));
  const spdK = toggle(s0.speedKeys, '倍速快捷键', (v) => save({ speedKeys: v }));
  const treeT = toggle(s0.replyTree, '楼中楼对话树', (v) => save({ replyTree: v }));
  const msgT = toggle(s0.msgRemind, '消息提醒', (v) => save({ msgRemind: v }));
  const tabRefreshT = toggle(s0.tabRefresh, '点击分类标签刷新列表', (v) => save({ tabRefresh: v }));
  // 推荐批次导航（v0.53）：占据分类栏原来的「换一批」位置；关闭后恢复原来的单级「上一批」
  const batchSizeIn = h('input', {
    type: 'number', class: 'city-in batch-size-in', min: '1', max: '100', step: '1',
    value: String(s0.batchSize), 'aria-label': '每批视频数', inputmode: 'numeric',
  }) as HTMLInputElement;
  const commitBatchSize = () => {
    const n = clampBatchSize(Number(batchSizeIn.value));
    batchSizeIn.value = String(n);
    if (n !== get().batchSize) void save({ batchSize: n });
  };
  batchSizeIn.addEventListener('change', commitBatchSize);
  batchSizeIn.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    commitBatchSize();
    batchSizeIn.blur();
  });
  const batchAutoSizeT = toggle(s0.batchAutoSize, '按窗口调整每批条数', (v) => save({ batchAutoSize: v }));
  const batchRefreshT = toggle(s0.batchRefresh, '批次条刷新按钮', (v) => save({ batchRefresh: v }));
  const batchPrefetchT = toggle(s0.batchPrefetch, '预载下一轮', (v) => save({ batchPrefetch: v }));
  const batchOpts = h('div', { class: 'batch-opts', 'data-collapsed': !s0.batchNav },
    row('按窗口调整每批条数', '根据当前网格列数显示两行视频', batchAutoSizeT),
    row('每批视频数', '关闭自动调整后手动设置，1–100 条', batchSizeIn),
    row('预载下一轮', '始终保留一轮预载：加载、换一批或翻到预载内容后自动补下一轮；关闭则到末批点右箭头才请求', batchPrefetchT),
    row('显示刷新按钮', '关闭后批次条只保留左右箭头；刷新键可在任意批次直接追加新内容', batchRefreshT));
  const batchNavT = toggle(s0.batchNav, '批次导航', (v) => { batchOpts.toggleAttribute('data-collapsed', !v); void save({ batchNav: v }); });

  const kw = chipInput(s0.filters.keywords, '输入关键词，回车添加；/正则/ 也可以', (v) => save({ filters: { keywords: v } }));
  const ups = chipInput(s0.filters.ups, 'UP 主昵称或 MID', (v) => save({ filters: { ups: v } }));
  const views = stepSlider([0, 1000, 10000, 50000, 100000, 1000000], s0.filters.minViews, (n) => (n ? `≥ ${fmtCount(n)}` : '不限'), (v) => save({ filters: { minViews: v } }), '最低播放量');
  const dur = segmented<string>([['0', '不限'], ['60', '1 分钟'], ['180', '3 分钟'], ['600', '10 分钟']], String(s0.filters.minDuration), (v) => save({ filters: { minDuration: Number(v) } }));
  const adsT = toggle(s0.hideAds, '隐藏广告', (v) => save({ hideAds: v }));
  const sponsorT = toggle(s0.sponsorSkip, '跳过视频内广告', (v) => save({ sponsorSkip: v }));
  const jumpT = toggle(s0.danmakuJump, '弹幕跳转建议', (v) => save({ danmakuJump: v }));
  const airT = toggle(s0.danmakuAirborne, '弹幕空降', (v) => save({ danmakuAirborne: v }));

  let wpSummary: WallpaperSummary | null = null;
  const openWallpaperManager = async () => {
    const res = await chrome.runtime.sendMessage({ margin: 'open-wallpaper-manager' }).catch(() => null);
    if (!res?.ok) say('无法打开动态壁纸库，请重试');
  };
  const mode = segmented<BgMode>([['random', '随机'], ['fixed', '固定'], ['image', '图片'], ['wallpaper', '动态壁纸'], ['off', '关闭']], s0.bg.mode, (v) => {
    if (v === 'image') { file.click(); return; }
    if (v === 'wallpaper') {
      if (!wpSummary?.count) {
        mode.set(get().bg.mode);
        say('请先在动态壁纸库导入视频或 Steam 431960 壁纸');
        void openWallpaperManager();
        return;
      }
      save({ bg: { mode: 'wallpaper', wallpaperId: get().bg.wallpaperId || wpSummary.activeId } });
      return;
    }
    save({ bg: { mode: v } });
  });
  const swatches = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': '背景样式' });
  const paintSwatches = (s = get()) => {
    const on = s.bg.mode === 'fixed' ? s.bg.shader : s.bg.mode === 'random' ? currentShader() : null;
    swatches.querySelectorAll<HTMLElement>('.sw-item').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === on)));
    // 用真实渲染的缩略图替换 CSS 色块（主题变了就重画）
    paintThumbs();
  };
  // 缩略图：缓存里有的立刻贴上；没有的等面板可见时再一帧画一张，不在页面加载时编译着色器
  let thumbsVisible = false;
  let thumbDelay = 0, thumbFrame = 0;
  const cancelThumbs = () => {
    clearTimeout(thumbDelay);
    cancelAnimationFrame(thumbFrame);
    thumbDelay = thumbFrame = 0;
  };
  const paintThumbs = () => {
    cancelThumbs();
    const t = (swatches.closest('.app') as HTMLElement | null)?.dataset.theme === 'light' ? 'light' : 'dark';
    if (swatches.dataset.thumbs === t) return;
    const chips = [...swatches.querySelectorAll<HTMLElement>('.sw-chip')];
    const todo: HTMLElement[] = [];
    for (const c of chips) { const url = cachedThumb(c.dataset.id as ShaderId, t); if (url) c.style.backgroundImage = `url(${url})`; else todo.push(c); }
    if (!todo.length) { swatches.dataset.thumbs = t; return; }
    if (!thumbsVisible || !sheet.isOpen()) return;
    const step = () => {
      thumbDelay = thumbFrame = 0;
      if (!thumbsVisible || !sheet.isOpen()) return;
      const c = todo.shift();
      if (!c) { swatches.dataset.thumbs = t; return; }
      const url = shaderThumb(c.dataset.id as ShaderId, t);
      if (url) c.style.backgroundImage = `url(${url})`;
      thumbFrame = requestAnimationFrame(step);
    };
    thumbDelay = window.setTimeout(step, 480);  // 等面板滑入动画结束再编译，免得动画卡
  };
  new IntersectionObserver((es) => { thumbsVisible = es.some((e) => e.isIntersecting); if (thumbsVisible) paintThumbs(); }).observe(swatches);
  sheet.el.addEventListener('margin:sheet', () => {
    cancelThumbs();
    if (sheet.isOpen() && thumbsVisible) paintThumbs();
  });
  for (const id of SHADER_IDS) {
    const b = h('button', { type: 'button', class: 'sw-item', role: 'radio', onclick: () => save({ bg: { mode: 'fixed', shader: id } }) },
      h('span', { class: `sw-chip sw-${id}`, 'data-id': id }), h('span', {}, SHADER_NAMES[id]));
    b.dataset.v = id;
    swatches.append(b);
  }
  // 随机范围：点掉不想随机到的样式（至少留一个）
  const poolBox = h('div', { class: 'pool-chips', role: 'group', 'aria-label': '随机范围' });
  let poolCur: ShaderId[] | null = null;  // 连点时 get() 可能还没收到上一次保存，先用本地值
  const poolOf = (s = get()) => { const p = poolCur ?? s.bg.pool ?? []; return p.length ? p : SHADER_IDS; };
  const paintPool = (s = get()) => { const p = poolOf(s); poolBox.querySelectorAll<HTMLElement>('button').forEach((b) => b.setAttribute('aria-pressed', String(p.includes(b.dataset.v as ShaderId)))); };
  for (const id of SHADER_IDS) {
    const b = h('button', { type: 'button', class: 'pool-chip', onclick: () => {
      const p = poolOf();
      const next = p.includes(id) ? p.filter((x) => x !== id) : [...p, id];
      if (!next.length) return;
      poolCur = next.length === SHADER_IDS.length ? [] : next;
      save({ bg: { pool: poolCur } });
      paintPool();
    } }, SHADER_NAMES[id]);
    b.dataset.v = id;
    poolBox.append(b);
  }
  paintPool();
  const intensity = rangeSlider(s0.bg.intensity, (n) => `${Math.round(n * 100)}%`, (v) => save({ bg: { intensity: v } }), '背景强度',
    (v) => dispatchEvent(new CustomEvent('margin:bg-intensity', { detail: v })));
  const wpBlur = stepSlider([0, 2, 4, 6, 8, 12, 16, 20, 24], clampWallpaperBlur(s0.bg.blur), (n) => (n ? `${n}px` : '清晰'), (v) => {
    dispatchEvent(new CustomEvent('margin:bg-blur', { detail: v }));
    save({ bg: { blur: v } });
  }, '背景模糊度');
  const wpFit = segmented<WallpaperFit>([['cover', '铺满裁切'], ['contain', '完整显示']], s0.bg.fit === 'contain' ? 'contain' : 'cover', (v) => save({ bg: { fit: v } }));
  const wpRate = segmented<string>(WALLPAPER_RATES.map((r) => [String(r), `${r}×`]), String(clampWallpaperRate(s0.bg.rate)), (v) => save({ bg: { rate: Number(v) } }));
  const wpRotate = segmented<WallpaperRotate>([['off', '关闭'], ['visit', '每次进页'], ['5m', '5分'], ['15m', '15分'], ['30m', '30分']], s0.bg.rotate ?? 'off', (v) => save({ bg: { rotate: v } }));
  const wpOpenBtn = h('button', { type: 'button', class: 'ghost small', onclick: () => void openWallpaperManager() }, icon(ICONS.play), h('span', {}, '打开动态壁纸库'));
  const wpStatText = h('small', {}, '支持本地 MP4 / WebM / GIF 与 Steam Wallpaper Engine（431960）');
  const refreshWpSummary = (raw: unknown) => {
    wpSummary = raw && typeof raw === 'object' ? (raw as WallpaperSummary) : null;
    wpStatText.textContent = wpSummary?.count
      ? `已导入 ${wpSummary.count} 项${wpSummary.activeTitle ? ` · 当前：${wpSummary.activeTitle}` : ''}`
      : '支持本地 MP4 / WebM / GIF 与 Steam Wallpaper Engine（431960）';
    drawers.forEach((f) => f(get()));
  };
  void chrome.storage.local.get(BG_WALLPAPER_SUMMARY_KEY).then((r) => refreshWpSummary(r[BG_WALLPAPER_SUMMARY_KEY])).catch(() => {});
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[BG_WALLPAPER_SUMMARY_KEY]) refreshWpSummary(changes[BG_WALLPAPER_SUMMARY_KEY].newValue);
  });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': '选择背景图片' });
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) { mode.set(get().bg.mode); return; }
    const url = await compressImage(f);
    await chrome.storage.local.set({ [BG_IMAGE_KEY]: url });
    save({ bg: { mode: 'image' } });
    // 已经是 image 模式时设置对象没变，storage.onChanged 不会触发，背景层得靠这个事件重读（#31）
    dispatchEvent(new CustomEvent('margin:bg-image'));
    say('背景图已更新');
  });
  const upload = h('button', { type: 'button', class: 'ghost small', onclick: () => file.click() }, icon(ICONS.image), h('span', {}, '上传图片'));
  const imageUrl = h('input', { type: 'url', class: 'city-in', placeholder: 'https://…', 'aria-label': '背景图片 URL', spellcheck: 'false' });
  const imagePreview = h('img', { alt: '背景图片预览', hidden: true, style: 'display:none;width:100%;max-height:160px;object-fit:cover;border-radius:12px' });
  const imageNote = h('small', { role: 'status', 'aria-live': 'polite' });
  const previewUrl = h('button', { type: 'button', class: 'ghost small' }, '预览');
  const applyUrl = h('button', { type: 'button', class: 'ghost small', disabled: true }, '应用链接');
  let imageRun = 0, previewedUrl = '';
  imageUrl.addEventListener('input', () => {
    imageRun++; previewedUrl = ''; applyUrl.disabled = true; previewUrl.disabled = false;
    imagePreview.hidden = true; imagePreview.style.display = 'none'; imageNote.textContent = '';
  });
  previewUrl.onclick = async () => {
    const run = ++imageRun;
    applyUrl.disabled = true; previewedUrl = '';
    try {
      const url = new URL(imageUrl.value.trim());
      if (url.protocol !== 'https:' || url.username || url.password) throw new Error('请填写 HTTPS 图片直链');
      previewUrl.disabled = true; imageNote.textContent = '正在加载图片…';
      const probe = new Image(); probe.referrerPolicy = 'no-referrer';
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => { probe.src = ''; reject(new Error('图片加载超时，请重试')); }, 12000);
        probe.onload = () => { clearTimeout(timer); resolve(); };
        probe.onerror = () => { clearTimeout(timer); reject(new Error('图片加载失败，请检查直链或防盗链限制')); };
        probe.src = url.href;
      });
      if (run !== imageRun) return;
      imagePreview.src = url.href; imagePreview.hidden = false; imagePreview.style.display = 'block';
      previewedUrl = url.href; applyUrl.disabled = false; imageNote.textContent = '图片可用，点击应用后设为背景';
    } catch (error) {
      if (run === imageRun) imageNote.textContent = error instanceof TypeError ? '请输入有效的 HTTPS 图片直链' : error instanceof Error ? error.message : '图片加载失败';
    } finally { if (run === imageRun) previewUrl.disabled = false; }
  };
  imageUrl.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); previewUrl.click(); }
  });
  applyUrl.onclick = async () => {
    if (!previewedUrl || applyUrl.disabled) return;
    const url = previewedUrl;
    applyUrl.disabled = true;
    imageUrl.disabled = true; previewUrl.disabled = true;
    try {
      await chrome.storage.local.set({ [BG_IMAGE_KEY]: url });
      await save({ bg: { mode: 'image' } });
      dispatchEvent(new CustomEvent('margin:bg-image'));
      imageNote.textContent = '链接背景已应用'; say('背景图已更新');
    } catch { imageNote.textContent = '保存失败，请重试'; }
    finally { applyUrl.disabled = previewedUrl !== url; imageUrl.disabled = false; previewUrl.disabled = false; }
  };
  void chrome.storage.local.get(BG_IMAGE_KEY).then(data => {
    const value = data[BG_IMAGE_KEY];
    if (!imageRun && !imageUrl.value && typeof value === 'string' && value.startsWith('https://')) imageUrl.value = value;
  }).catch(() => {});

  // ── 数据：导出 / 导入设置与足迹（JSON 文件，只在本机处理） ──
  const exportData = async () => {
    try {
      const activity = await exportActivity();
      const data = { app: 'margin', format: 1, version: chrome.runtime.getManifest().version, exportedAt: new Date().toISOString(), settings: get(), activity };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const manifest = chrome.runtime.getManifest();
      const filename = `margin-backup-${manifest.version_name || manifest.version}-${new Date().toISOString().slice(0, 10)}.json`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      // 这里只接入本函数创建的 Blob URL，不放宽通用链接的安全过滤。
      a.href = url; a.download = filename; a.hidden = true;
      document.body.append(a);
      try { a.click(); } finally { a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60_000); }
      const days = sanitizeActivity(activity);
      say(`已发起导出：${filename}（设置和${days ? ` ${Object.keys(days).length} 天足迹` : '原始足迹数据'}）。保存位置请在浏览器下载记录中查看。`);
    } catch { say('导出失败，请重试；若浏览器拦截下载，请检查下载提示。'); }
  };
  const json = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, 'aria-label': '选择要导入的备份文件' });
  let importing = false;
  json.addEventListener('change', async () => {
    const f = json.files?.[0];
    json.value = '';
    if (!f || importing) return;
    let raw: Record<string, unknown>;
    try {
      if (f.size > 5e6) throw new Error('文件太大');
      raw = JSON.parse(await f.text());
      if (!raw || typeof raw !== 'object' || raw.app !== 'margin') throw new Error('不是映间导出的备份文件');
    } catch (e) { say(`导入失败：${(e as Error).message || '文件格式不对'}`); return; }
    const settings = raw.settings === undefined ? null : sanitizeSettings(raw.settings);
    const activity = raw.activity === undefined ? null : sanitizeActivity(raw.activity);
    if (!settings && !activity) { say('导入失败：备份里没有可用的设置或足迹'); return; }
    const days = activity ? Object.keys(activity).length : 0;
    const parts = [settings ? '用备份覆盖当前设置（主题、背景、过滤）' : '', days ? `合并 ${days} 天足迹（同一天取较长时长、较早首次打开）` : ''].filter(Boolean);
    const when = typeof raw.exportedAt === 'string' ? `（${raw.exportedAt.slice(0, 10)} 导出）` : '';
    if (!confirm(`导入映间备份${when}：\n· ${parts.join('\n· ')}\n\n继续吗？`)) return;
    importing = true; importBtn.disabled = true;
    let savedDays = 0;
    try {
      if (activity && days) { await importActivity(activity); savedDays = days; }
      if (settings) await replaceSettings(settings);
      say(`已导入${settings ? '设置' : ''}${settings && days ? '和' : ''}${days ? ` ${days} 天足迹` : ''}`);
    } catch (e) {
      const reason = e instanceof Error ? e.message : '保存失败，请重试';
      say(savedDays ? `已导入 ${savedDays} 天足迹，但设置导入失败：${reason}` : `导入失败：${reason}`);
    } finally { importing = false; importBtn.disabled = false; }
  });
  const exportBtn = h('button', { type: 'button', class: 'ghost small', onclick: exportData }, h('span', {}, '导出'));
  const importBtn = h('button', { type: 'button', class: 'ghost small', onclick: () => json.click() }, h('span', {}, '导入'));


  /* ---------- 实验功能：App 推荐流（v0.48） ---------- */
  const appT = toggle(s0.appFeed, 'App 推荐流', (v) => save({ appFeed: v }));
  const rankT = toggle(s0.rerank, 'X 式重排', (v) => save({ rerank: v }));
  const appStat = h('small', { class: 'af-stat' }, '…');
  const appQrBox = h('div', { class: 'af-qr', hidden: true });
  const appQrNote = h('small', { class: 'af-note' });
  const appBtn = h('button', { type: 'button', class: 'ghost small' }, h('span', {}, '扫码授权')) as HTMLButtonElement;
  const appOff = h('button', { type: 'button', class: 'ghost small', hidden: true }, h('span', {}, '取消授权')) as HTMLButtonElement;
  let pollT = 0, pollRun = 0;
  let authed = false;
  const rememberT = toggle(false, '记住授权', async (enabled) => {
    rememberT.disabled = true;
    try {
      const result = await appRemember(enabled);
      if (!result.ok) throw new Error(result.error || '保存失败');
      await paintApp();
    } catch {
      rememberT.setAttribute('aria-checked', String(!enabled));
      say('授权选项保存失败，请重试');
    } finally { rememberT.disabled = false; }
  });
  rememberT.disabled = true;
  const stopPoll = () => {
    window.clearTimeout(pollT); pollT = 0; pollRun++;
    appBtn.disabled = false; appQrBox.hidden = true; appQrNote.textContent = '';
  };
  sheet.el.addEventListener('margin:sheet', () => { if (!sheet.isOpen()) stopPoll(); });
  const paintApp = async () => {
    const st = await appState().catch(() => null);
    authed = !!st?.authed;
    rememberT.setAttribute('aria-checked', String(st?.remember === true));
    rememberT.disabled = !st?.ok;
    appStat.textContent = authed ? `已授权 · UID ${st!.mid}${st!.exp ? ` · ${new Date(st!.exp * 1000).toLocaleDateString()} 到期` : ''}` : '未授权：推荐来自 App，但不是你的个性化推荐';
    appBtn.querySelector('span')!.textContent = authed ? '重新扫码' : '扫码授权';
    appOff.hidden = !authed;
    drawers.forEach((f) => f());
  };
  const drawQr = (text: string) => import('qrcode-generator').then(({ default: qrcode }) => {
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    const svg = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges" role="img" aria-label="授权二维码"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#111"/></svg>`, 'image/svg+xml').documentElement;
    return document.importNode(svg, true);
  });
  appBtn.onclick = async () => {
    stopPoll();
    const run = pollRun;
    const active = () => run === pollRun && sheet.isOpen() && sheet.el.isConnected;
    appBtn.disabled = true;
    const r = await appQr().catch((e) => ({ ok: false, error: String(e) } as { ok: boolean; url?: string; code?: string; error?: string }));
    if (!active()) return;
    appBtn.disabled = false;
    if (!r.ok || !r.url || !r.code) { say(`拿不到二维码：${r.error || '网络错误'}`); return; }
    const qr = await drawQr(r.url).catch(() => null);
    if (!active()) return;
    if (!qr) { say('二维码生成失败，请重试'); return; }
    appQrBox.replaceChildren(qr);
    appQrBox.hidden = false;
    appQrNote.textContent = '用手机 B 站 App 扫一扫，在手机上点「确认登录」';
    const code = r.code;
    const started = Date.now();
    const tick = async () => {
      if (!active()) return;
      if (Date.now() - started > 180_000) { appQrBox.hidden = true; appQrNote.textContent = '二维码已过期，再点一次「扫码授权」'; return; }
      const p = await appPoll(code, active).catch((error) => ({ state: 'error' as const, error: String(error) }));
      if (!active()) return;
      if (p?.state === 'done') { appQrBox.hidden = true; appQrNote.textContent = ''; say('授权好了，推荐换成你手机上的那套'); if (!get().appFeed) await save({ appFeed: true }); await paintApp(); return; }
      if (p?.state === 'expired') { appQrBox.hidden = true; appQrNote.textContent = '二维码已过期，再点一次「扫码授权」'; return; }
      if (p?.state === 'error') { appQrBox.hidden = true; appQrNote.textContent = `授权失败：${p.error || '服务暂时不可用'}，可重新扫码`; return; }
      if (p?.state === 'scanned') appQrNote.textContent = '已扫码，请在手机上确认';
      pollT = window.setTimeout(tick, 2000);
    };
    pollT = window.setTimeout(tick, 2000);
  };
  appOff.onclick = async () => {
    stopPoll();
    appOff.disabled = appBtn.disabled = true;
    try {
      const result = await appRevoke();
      if (!result?.ok) throw new Error('取消授权失败');
      say('已取消授权，本机的授权凭证已删除');
      await paintApp();
    } catch { say('取消授权失败，请重试'); }
    finally { appOff.disabled = appBtn.disabled = false; }
  };
  paintApp();

  /**
   * 抽屉（v0.47.4，用户：非必要的设置收进抽屉）：标题行 + 当前值摘要 + 箭头，点开后高度用 grid 0fr→1fr 过渡，
   * 不读布局；收起时内容 inert，不进 Tab 顺序。参考 21st「Accordion」(coss.com) 与「Disclosure」(hero_ui) 的结构与键盘行为，原生重写。
   */
  const drawers: ((s?: Settings) => void)[] = [];
  const drawer = (title: string, sum: (s: Settings) => string, ...kids: (Node | null)[]) => {
    const id = `sd-${drawers.length}`;
    const note = h('small', { class: 'sd-sum' });
    const inner = h('div', { class: 'sd-in' }, ...kids.filter(Boolean) as Node[]);
    const panel = h('div', { class: 'sd-panel', id, role: 'region' }, inner);
    const btn = h('button', { type: 'button', class: 'sd-head', 'aria-expanded': 'false', 'aria-controls': id },
      h('span', { class: 'sd-t' }, title), note, h('span', { class: 'sd-chev', 'aria-hidden': 'true' })) as HTMLButtonElement;
    btn.querySelector('.sd-chev')!.append(icon(ICONS.chevronDown));
    const wrap = h('div', { class: 'sd' }, btn, panel);
    btn.onclick = () => setSettingsDrawerOpen(wrap, !wrap.hasAttribute('data-open'));
    const paint = (s = get()) => { note.textContent = sum(s); };
    drawers.push(paint); paint(); setSettingsDrawerOpen(wrap, false);
    return wrap;
  };
  const sub = (title: string) => h('h4', { class: 'stg-sub' }, title);
  const palSpeedRow = row('搜索框展开速度', '点击搜索框展开命令面板的动画速度（%），50–200 之间，100 为默认；只在「新版」搜索栏下生效', palSpeedIn);
  const hideHotT = toggle(s0.hideHotSearch, '隐藏热搜', (v) => save({ hideHotSearch: v }));
  const playbackNote = h('p', { class: 'stg-warn', hidden: watch.getAttribute('aria-checked') === 'true' },
    '当前已关闭「其他页面重设计」，本组设置不会生效。',
    h('button', { type: 'button', class: 'ghost small', onclick: () => watch.click() }, '立即开启'));
  /** 子项随母项变灰（#239）：[子控件, 母项条件…]。母项不满足时子项所在行 data-off，行内控件 disabled；
   *  只解禁自己禁掉的（记 data-dep-off），不碰检查更新进行中、授权等本来就可能 disabled 的控件。
   *  条件读开关的 aria-checked 而不是 get()：storage 回写是异步的，点完要立刻看到。依赖表在 sections 之后（见 paintDeps）。 */
  const on = (t: HTMLElement) => () => t.getAttribute('aria-checked') === 'true';
  const off = (t: HTMLElement) => () => t.getAttribute('aria-checked') !== 'true';
  const resetAll = () => {
    if (!confirm('恢复默认设置？主题、背景、过滤等都会回到初始值；足迹、搜索记录及其开关、自定义背景图片不受影响。')) return;
    resetSettings().then(() => say('已恢复默认设置')).catch(() => say('恢复失败，请重试'));
  };

  const updateStatus = h('small', { role: 'status', 'aria-live': 'polite', style: 'display:block;max-width:240px;margin-top:6px;white-space:normal;overflow-wrap:anywhere;line-height:1.5' });
  const checkUpdate = h('button', { type: 'button', class: 'ghost small', onclick: async () => {
    if (checkUpdate.disabled) return;
    checkUpdate.disabled = true; updateStatus.textContent = '正在检查更新…';
    try {
      const result = await requestReleaseCheck('manual');
      const installed = chrome.runtime.getManifest().version;
      const link = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
      updateStatus.replaceChildren(releaseCheckMessage(result, installed));
      if (result.status === 'current' || result.status === 'cached') {
        if (newerRelease(result.info.tag, installed)) updateStatus.append(' ', link(result.info.url, '查看新版'));
      } else {
        if ('info' in result && result.info) updateStatus.append(' ', link(result.info.url, '上次确认的发布页'));
        updateStatus.append(' ', link(RELEASE_LATEST, 'GitHub 最新正式版'), ' · ', link(RELEASE_MIRROR, 'Gitee 镜像'));
      }
      if (result.status === 'limited') {
        const fallback = h('button', { type: 'button', class: 'ghost small', onclick: async () => {
          const opened = await chrome.runtime.sendMessage({ margin: 'open-release-check' }).catch(() => null);
          if (!opened?.ok) fallback.replaceWith('无法打开检查页，请直接访问发布页。');
        } }, '通过官方发布页检查');
        updateStatus.append(' ', fallback);
      }
    } finally {
      checkUpdate.disabled = false;
      if (sheet.isOpen()) {
        const bottom = updateStatus.getBoundingClientRect().bottom, edge = sheet.body.getBoundingClientRect().bottom;
        if (bottom > edge) sheet.body.scrollTop += bottom - edge + 8;
      }
    }
  } }, '检查更新') as HTMLButtonElement;
  /** 更新提醒的检查周期（小时）：0 = 不检查，默认关闭 */
  const intervalOptions: [string, string][] = [['0', '关闭'], ['1', '1 小时'], ['6', '6 小时'], ['12', '12 小时'], ['24', '每天'], ['72', '3 天'], ['168', '每周']];
  const updateInterval = segmented<string>(intervalOptions, String(s0.updateInterval), (v) => save({ updateInterval: Number(v) }));
  sheet.section('overview', '总览', '常用的开关都在这里；可按类别切换查看全部设置。',
    row('启用 MARGIN', '关闭后本页立即恢复 B 站原版；也可以在扩展弹窗里重新打开', enabledT),
    row('其他页面重设计', '首页以外的总开关。搜索、空间、消息、历史、专栏等页面由此控制', watch),
    block('按页面重设计', '首页控制站点首页。动态包括动态列表、单条动态和图文，直播包括直播首页和直播间，播放页包括视频、播放列表和番剧。取消选中可恢复原站，也可在扩展弹窗重新开启', pages),
    block('明暗', '跟随系统时随浏览器的深浅色自动切换', theme),
    row('消息提醒', '关闭后停止轮询消息和动态未读数，同时隐藏顶栏的消息和动态角标', msgT),
    h('div', { class: 'row' },
      h('div', { class: 'row-label' },
        h('span', {}, '关于'),
        h('small', {}, `映间 MARGIN ${version} · 非 B 站官方扩展`)),
      h('div', { class: 'stg-links' },
        h('a', { href: 'https://github.com/jiuyang5354/bilibili-margin', target: '_blank', rel: 'noopener noreferrer' }, 'GitHub'),
        h('a', { href: 'https://github.com/jiuyang5354/bilibili-margin/releases', target: '_blank', rel: 'noopener noreferrer' }, '更新日志'))),
    h('div', { class: 'block' }, releaseHistory()),
    row('版本更新', '商店版由浏览器自动更新；解压安装版下载后覆盖原文件夹并重新加载。', h('div', { style: 'max-width:240px;min-width:0;text-align:right' }, checkUpdate, updateStatus)),
    h('div', { class: 'row' },
      h('div', { class: 'row-label' },
        h('span', {}, '恢复默认设置'),
        h('small', {}, '保留足迹、搜索记录及其开关和自定义背景图片')),
      h('button', { type: 'button', class: 'ghost small danger', onclick: resetAll }, '恢复默认')));

  sheet.section('appearance', '外观', '配色、质感、字体和背景。',
    row('强调色', '按钮、选中态和关键数字的主题色', accent),
    row('界面质感', '柔和磨砂、Apple 极清、强折射棱镜或简洁平面', glass),
    row('封面悬停预览', '鼠标停留半秒后静音播放', preview),
    row('控件动效', '按钮、面板、三连和卡片过渡；背景与天气独立设置', effects),
    row('减少动画', '暂停背景、天气、悬停和开场动画，固定账号工牌；系统减少动态效果始终生效', reduceM),
    row('开场动画', '每次打开浏览器后第一次进首页播放，点一下可跳过', intro),
    sub('字体'),
    block('标题字体', '页面标题和大号文字用衬线（宋体）还是无衬线（黑体）', fontS),
    block('正文字体', '填本机已经装好的字体名；标题选「无衬线」时标题也用它。留空 = 映间默认', fontBox),
    row('数字用等宽字体', '播放量、时间、UID 这些小字；关掉后和正文字体一致', monoT),
    block('内容缩放', '字太小时放大首页、空间、消息、历史、动态的内容区；播放页和搜索页用浏览器缩放（Ctrl +）', zoomS),
    sub('布局'),
    block('圆角', '卡片、按钮、面板的圆角大小；头像这类圆形不受影响', radS),
    row('收藏夹直接展开', '点收藏夹直接列出全部视频，不再先弹出最近 4 个', favD),
    row('收藏夹列数', null, favCols),
    row('账号卡片可拖拽', '控件动效开启且允许动画时可拖拽；固定时也能点击翻面', idD),
    row('动态页关注列表', '显示左侧关注列表，顶部头像条保留', followListT),
    block('动态页布局', '左侧关注将近期更新移到左栏，直播移到右栏；选择 UP 后回到顶部', feedLayout),
    row('动态字号', '动态页与个人空间动态正文大小（px）', dfsS),
    row('动态自动刷新', '停在动态页顶部时检测到新动态自动刷新；关闭后仅弹出新动态提示胶囊', feedAutoT),
    sub('背景'),
    block('模式', '随机：每次打开换一款，不连续重复', mode),
    h('div', { class: 'row' },
      h('div', { class: 'row-label' }, h('span', {}, '动态壁纸库'), wpStatText),
      wpOpenBtn),
    block('样式', null, swatches),
    drawer('随机范围', s => { const n = s.bg.pool?.length ?? 0; return n ? `${n} / ${SHADER_IDS.length} 款` : '全部'; },
      h('p', { class: 'sd-note' }, '随机模式只在点亮的样式里挑；太花的点掉就不会再随机到'), poolBox),
    drawer('强度与自定义图片', () => '',
      block('强度', null, intensity),
      h('div', { class: 'row' },
        h('div', { class: 'row-label' }, h('span', {}, '自定义图片'), h('small', {}, '压缩后只保存在本机')),
        upload, file),
      block('图片链接', '粘贴 HTTPS 图片直链。应用后由浏览器加载，图片服务会收到请求 IP。',
        h('div', { class: 'city-box' }, h('div', { class: 'city-row' }, imageUrl, previewUrl, applyUrl), imageNote, imagePreview))),
    drawer('动态壁纸与 Steam 431960', () => (wpSummary?.count ? `${wpSummary.count} 项` : '未导入'),
      block('背景模糊度', '作用于动态壁纸与自定义图片，减轻杂乱画面对文字的干扰', wpBlur),
      block('画面适配', '铺满裁切会填满整个视口；完整显示保留画面全貌', wpFit),
      block('播放速度', '视频壁纸的播放速率（切页或视频全屏时自动暂停省电）', wpRate),
      block('多壁纸轮播', '在已加入轮播的动态壁纸间自动切换', wpRotate)));

  sheet.section('home', '首页', '首页显示什么、怎么排。',
    row('搜索框', '关掉后用顶栏的小搜索框', searchT),
    row('日期栏', '推荐上方的日期和「For You」', dateT),
    row('换一批按钮', null, refreshT),
    row('足迹热力图', '关掉只是不显示，足迹照样在本机记录', foot),
    row('天气', '显示首页天气卡片；关闭后隐藏卡片且不再请求天气和城市定位', wxT),
    drawer('天气城市与卡片信息', () => { const l = savedLoc(); return l?.manual ? l.name : '自动定位'; },
      block('天气城市', '选中候选固定城市；点击「自动」恢复 IP 定位', cityBox),
      block('卡片信息', '选择首页视频卡片显示的信息和播放按钮', cardBits)),
    block('每行视频', '自动按窗口宽度排 6–8 个；也可以固定 4 / 5 / 6 个，卡片更大', cols),
    block('首页默认分区', '下次打开首页时显示', homeDefaultTab),
    block('首页卡片字号', '调整标题和下方信息的字号，保留封面大小和列数', homeTextSize),
    row('直播悬停预览', '在首页「直播」分区停留片刻后加载静音画面，移开即停止', livePreviewT),
    block('老片回顾来源', '随机回顾里包含的视频来源，至少保留一项', classicSources),
    block('内容宽度', '当前保持 2024px 上限；收窄到 1600px 居中；自适应利用大屏宽度。小窗口沿用原布局', homeWidth),
    block('版块顺序', '上移 / 下移调整首页版块；修改后立即生效', orderBox),
    row('批次导航', '每次「换一批」只加载一页，底部左右箭头切换批次；开启后推荐页不再随滚动自动补页', batchNavT),
    batchOpts,
    row('点击分类标签刷新列表', null, tabRefreshT));

  sheet.section('bar', '搜索与顶栏', '顶栏搜索框、快捷键和入口。',
    block('搜索栏样式', '旧版保留原顶栏搜索框，新版原位展开搜索面板并轮播热搜', searchStyle),
    palSpeedRow,
    row('隐藏热搜', '关闭搜索框热搜轮播、搜索面板热搜词与动态页右侧热搜榜', hideHotT),
    row('Ctrl+K 打开命令面板', '关闭后仍可按 / 打开', cmdKT),
    row('搜索页「命令」按钮', '在搜索页顶栏显示「命令 Ctrl K」按钮；隐藏后仍可用快捷键打开，也可右键该按钮快速隐藏', searchCmdBtnT),
    row('悬停指示', '指示条跟随鼠标移到的顶栏图标；关闭后跟随点击', hoverT),
    row('顶栏显示文字', '在快捷入口图标旁显示名称，默认关闭', labelsT),
    row('顶栏固定在页面顶部', '开启后顶栏停留在页面最上方随页面滚走，不再跟随滚动悬浮遮挡内容', headerStaticT),
    drawer('顶栏入口', s => { const n = s.headHide.length + Number(!s.courseEnabled); return n ? `已隐藏 ${n} 个` : '全部显示'; },
      h('p', { class: 'sd-note' }, '「课程」默认关闭，开启后显示顶栏书本入口，并应用课程列表与播放页样式。「足迹」位于首页顶栏。「原版」位于播放、搜索及其他换肤页顶栏。可用箭头调整入口顺序'),
      headList, h('div', { class: 'hl-foot' }, headReset)));

  sheet.section('playback', '播放页', '播放器、评论和弹幕。',
    playbackNote,
    row('视频进度悬浮窗', '显示当前视频或合集的播放位置。跳集会改变进度，不记录实际学习时长。', videoProgressT),
    row('进度卡片显示方式', '悬浮卡片可拖动，固定卡片显示在右侧选集上方。两种方式均可最小化。', videoProgressModeS),
    row('顶栏下滚自动隐藏', '播放页向下滚动时收起固定顶栏，向上滚动或鼠标移到顶部边缘时恢复；小窗 / 弹出窗口会自动隐藏顶栏', watchHeaderHideT),
    row('HD 分栏布局', '左栏大屏播放、右栏独立滚动查看评论或推荐（仅普通播放页且视口 ≥1024px 生效，开启后优先于自动宽屏）', watchHdLayoutT),
    row('HD 右侧栏宽度', '调整 HD 分栏右侧评论 / 推荐区宽度', watchHdWidthS),
    row('HD 右侧默认显示', '打开视频时右侧优先展示评论或相关推荐', watchHdTabS),
    row('视频氛围光', '在播放器四周显示随画面变化的柔光，受限视频不显示', glowT),
    row('隐藏片尾推荐', '隐藏播放结束时的推荐卡片，保留原有连播设置', endRecsT),
    row('播放器圆角', '关闭后保留完整矩形画面，其他卡片圆角不变', cornersT),
    row('RTX 视频增强兼容', '关闭播放器圆角裁剪与视频区遮罩，保证直通硬件叠加层以稳定触发 NVIDIA RTX 超分 / RTX HDR', rtxCompatT),
    row('SDR 转 HDR 增强', '通过 WebGPU Extended HDR 将 SDR 视频高光拓展至 HDR 屏幕（默认关闭，可在播放器栏按钮或按 Alt+H 一键切换）', hdrEnhanceT),
    row('HDR 增强强度', '调整 SDR 转 HDR 的高光拓展幅度', hdrStrengthS),
    row('评论背景不透明度', '只调整播放页评论底色。0% 全透明，滑到最左端跟随主题', opacityS),
    row('评论字号', '视频、动态评论与输入文字大小（px）', cfsS),
    row('宽屏模式', '有播放器时自动进入宽屏；番剧、列表和稍后再看等页面同样生效；和自动网页全屏同时开启时优先网页全屏', wideT),
    row('连播方式扩展', '开启后可分别控制合集、分P、番剧与推荐的连播，需把官方「播放方式」设为自动切集', autoExtT),
    row('自动网页全屏', '有播放器的页面打开后自动铺满浏览器窗口，按 Esc 退出', autoW),
    row('网页全屏时可滚动', '网页全屏下往下滚就能看评论，播放器跟着滚走', webS),
    row('倍速快捷键', 'X 减速、C 加速（每次 0.1×），Z 在当前倍速和 1× 之间切换', spdK),
    row('楼中楼对话树', '展开的楼中楼按「谁回复谁」缩进排列，用细线连起来，最多缩进三层', treeT),
    row('弹幕空降', h('span', {}, '默认关闭；点击带下划线的弹幕时间跳转，可撤销。只在本机解析。'), airT),
    row('弹幕跳转建议', '默认关闭；普通 BV 视频中至少 3 个不同发送者给出相同空降时间时提示，点击跳转，可撤销。仅从 B 站读取当前分 P 的弹幕。', jumpT),
    drawer('视频 CDN 节点', s => CDNS.find(([x]) => x === s.cdn)?.[1] ?? 'B 站默认',
      h('p', { class: 'sd-note' }, '卡顿或加载慢时换一个节点试试；测的是连接延迟，数字越小越好。确认设置前使用原址，之后的新播放请求生效'),
      cdnList, h('div', { class: 'hl-foot' }, cdnTest)));

  sheet.section('filter', '内容过滤', '屏蔽不想看的内容。',
    block('屏蔽关键词', '标题或视频标签包含即隐藏（首页、搜索、播放页推荐、动态等全站生效）', kw),
    block('屏蔽 UP 主', '可从视频卡片的「更多」菜单屏蔽', ups),
    drawer('播放量与时长', () => '',
      block('最低播放量', null, views),
      block('最短时长', null, dur)),
    row('隐藏广告', '隐藏播放页、搜索页、热门排行和番剧页的推广内容', adsT),
    row('跳过视频内广告', '按 B 站视频明确标注的广告章节跳过，可撤销。未标记的片段正常播放。', sponsorT));

  sheet.section('privacy', '隐私与数据', '外部服务、搜索记录和备份。',
    row('允许外部辅助服务', '默认关闭；开启后允许天气定位、天气查询和 GitHub 更新查询。服务会接收请求 IP。', externalT),
    block('更新提醒', '默认关闭。开启后按周期自动查一次最新正式版，发现新版时在扩展图标上标「新」并在页面上提醒一次。安装仍然走官方发布页手动下载，扩展不碰扩展文件夹；商店安装的版本由浏览器自己更新，这里只针对解压安装。', updateInterval),
    row('保存最近搜索', '默认关闭。开启后在扩展内保留搜索历史，最多 8 条、30 天过期。不读取、迁移或删除网页中的旧版记录。', historyT),
    row('搜索记录', null, clearHistory),
    h('p', { class: 'stg-note' }, 'App 授权默认仅保留在当前会话；可在实验功能中开启「记住授权」，最多保存 30 天。'),
    h('div', { class: 'row' },
      h('div', { class: 'row-label' },
        h('span', {}, '备份与迁移'),
        h('small', {}, '设置和足迹导出成 JSON 文件；不含自定义背景图片')),
      h('div', { class: 'data-acts' }, exportBtn, importBtn), json));

  sheet.section('lab', '实验功能', '可能随版本调整的功能，默认关闭。',
    row('App 推荐流', '首页「推荐」改用手机 App 的推荐；关掉就是网页版原来的推荐', appT),
    drawer('App 授权', () => (authed ? '已授权' : '未授权'),
      h('p', { class: 'sd-note' }, '用 B 站 App 扫码授权，可随时取消。默认重启浏览器后需重新扫码。'),
      row('记住授权', '默认关闭。开启后在本机保留最多 30 天，以 B 站有效期为上限；关闭后仅保留当前会话。', rememberT),
      h('div', { class: 'af-row' }, appStat, h('div', { class: 'data-acts' }, appBtn, appOff)), appQrBox, appQrNote),
    row('X 式重排', '按你的观看历史重新排：常看完的 UP 往前，秒退和「不感兴趣」的往后，混入关注的人 48 小时内的新稿，看过的不再出现。只在本机计算，可和 App 推荐流一起用', rankT));

  const deps: [HTMLElement, ...(() => boolean)[]][] = [
    [batchAutoSizeT, on(batchNavT)], [batchSizeIn, on(batchNavT), off(batchAutoSizeT)],
    [batchPrefetchT, on(batchNavT)], [batchRefreshT, on(batchNavT)],
    [watchHeaderHideT, off(headerStaticT)],
    [videoProgressModeS, on(videoProgressT)],
    [watchHdWidthS, on(watchHdLayoutT)],
    [watchHdTabS, on(watchHdLayoutT)],
    [updateInterval, on(externalT)],   // 更新提醒查 GitHub（background/update-reminder）
    // 「检查更新」按钮保持可点：外部服务关闭时点击会提示去隐私分类开启（reported-20261118 回归）
    [intro, off(reduceM)],             // shouldPlayIntro：减少动画时不放开场
    [idD, on(effects), off(reduceM)],  // 账号卡片：控件动效关或减少动画时固定（user-menu）
    [hdrStrengthS, on(hdrEnhanceT)],
  ];
  const paintDeps = () => {
    const style = searchStyle.querySelector<HTMLElement>('[aria-checked="true"]')?.dataset.v ?? 'classic';
    palSpeedRow.toggleAttribute('data-off', style !== 'new');
    palSpeedIn.disabled = style !== 'new';
    playbackNote.hidden = watch.getAttribute('aria-checked') === 'true';
    for (const [control, ...conds] of deps) {
      const host = control.closest<HTMLElement>('.row, .block');
      if (!host) continue;
      const live = conds.every((c) => c());
      host.toggleAttribute('data-off', !live);
      for (const el of host.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('button, input, select, textarea')) {
        if (el.classList.contains('stg-row-reset')) continue;
        if (!live) { if (!el.disabled) { el.disabled = true; el.dataset.depOff = ''; } }
        else if ('depOff' in el.dataset) { el.disabled = false; delete el.dataset.depOff; }
      }
    }
  };
  const bindings: [HTMLElement, ...Preference[]][] = [
    [enabledT, 'enabled'], [watch, 'watch'], [pages, 'pageOff'], [theme, 'theme'], [msgT, 'msgRemind'],
    [accent, 'accent'], [glass, 'glass', 'glassPreset'], [preview, 'hoverPreview'], [effects, 'uiEffects'], [reduceM, 'reduceMotion'], [intro, 'intro'],
    [fontS, 'titleFont'], [fontIn, 'bodyFont'], [monoT, 'monoNum'], [zoomS, 'zoom'], [radS, 'radius'],
    [favD, 'favDirect'], [favCols, 'favColumns'], [idD, 'idDrag'], [followListT, 'feedFollowList'], [feedLayout, 'feedLayout'],
    [dfsS, 'dynamicSize'], [feedAutoT, 'feedAutoRefresh'], [mode, { bg: 'mode' }], [swatches, { bg: 'shader' }],
    [poolBox, { bg: 'pool' }], [intensity, { bg: 'intensity' }],
    [wpBlur, { bg: 'blur' }], [wpFit, { bg: 'fit' }], [wpRate, { bg: 'rate' }], [wpRotate, { bg: 'rotate' }],
    [searchT, { homeHide: ['search'] }], [dateT, { homeHide: ['date'] }], [refreshT, { homeHide: ['refresh'] }],
    [foot, 'footprint'], [wxT, 'weather'], [cardBits, { homeHide: CARD_BITS.map(([bit]) => bit) }],
    [cols, 'cols'], [homeDefaultTab, 'homeDefaultTab'], [classicSources, 'classicSources'], [homeWidth, 'homeWidth'],
    [homeTextSize, 'homeTextSize'], [livePreviewT, 'liveHoverPreview'],
    [orderBox, 'homeOrder'], [batchNavT, 'batchNav'], [batchAutoSizeT, 'batchAutoSize'], [batchSizeIn, 'batchSize'],
    [batchPrefetchT, 'batchPrefetch'], [batchRefreshT, 'batchRefresh'], [tabRefreshT, 'tabRefresh'],
    [searchStyle, 'searchStyle'], [palSpeedIn, 'paletteSpeed'], [hideHotT, 'hideHotSearch'], [cmdKT, 'cmdK'],
    [searchCmdBtnT, { headHide: [SEARCH_COMMAND_ENTRY] }],
    [hoverT, 'headHover'], [labelsT, 'headLabels'], [headerStaticT, 'headerStatic'], [headList, 'headHide', 'headOrder', 'courseEnabled'],
    [videoProgressT, 'videoProgress'], [videoProgressModeS, 'videoProgressMode'],
    [watchHeaderHideT, 'watchHeaderHide'], [watchHdLayoutT, 'watchHdLayout'], [watchHdWidthS, 'watchHdWidth'], [watchHdTabS, 'watchHdTab'], [glowT, 'videoGlow'], [endRecsT, 'hideEndRecs'], [cornersT, 'playerCorners'], [rtxCompatT, 'rtxCompat'], [hdrEnhanceT, 'hdrEnhance'],
    [hdrStrengthS, 'hdrStrength'], [cfsS, 'commentSize'], [opacityS, 'commentOpacity'], [wideT, 'wide'], [autoExtT, 'autoplayExt'], [autoW, 'autoWeb'],
    [webS, 'webScroll'], [spdK, 'speedKeys'], [treeT, 'replyTree'], [airT, 'danmakuAirborne'], [jumpT, 'danmakuJump'], [cdnList, 'cdn'],
    [kw, { filters: 'keywords' }], [ups, { filters: 'ups' }], [views, { filters: 'minViews' }], [dur, { filters: 'minDuration' }],
    [adsT, 'hideAds'], [sponsorT, 'sponsorSkip'], [externalT, 'privacyExternal'], [updateInterval, 'updateInterval'],
    [historyT, 'searchHistory'], [appT, 'appFeed'], [rankT, 'rerank'],
  ];
  const reset = async (keys: Preference[], button: HTMLButtonElement, section = false) => {
    try {
      const saved = await save(resetPreferences(get(), keys));
      panel.sync(saved);
      if (sheet.isOpen() && !button.getClientRects().length) sheet.focusFilter();
      if (section) say('本页设置已重置');
    } catch { say('重置失败，请重试'); }
  };
  const items = bindings.map(([control, ...keys]) => {
    const host = control.closest<HTMLElement>('.row, .block, .sd-in')!;
    host.dataset.pref = keys.map(preferenceName).join(' ');
    const button = h('button', { type: 'button', class: 'stg-row-reset' }, '重置');
    button.onclick = () => void reset(keys, button);
    const tools = h('span', { class: 'stg-row-state', hidden: true }, h('span', { class: 'stg-mod-label' }, '已修改'), button);
    // Keep the modified indicator and search result, but only explicit opt-out may erase history.
    if (control === historyT) button.remove();
    (host.querySelector('.row-label') ?? host).append(tools);
    const defaults = keys.map(key => JSON.stringify(preferenceValue(DEFAULTS, key, siteOrder)));
    return { host, keys, defaults, tools };
  });
  for (const section of sheet.el.querySelectorAll<HTMLElement>('.stg-sec')) {
    const keys = items.filter(item => section.contains(item.host)).flatMap(item => item.keys).filter(key => key !== 'searchHistory');
    const button = h('button', { type: 'button', class: 'ghost small stg-section-reset', hidden: true, disabled: true }, '重置本页');
    button.onclick = () => void reset(keys, button, true);
    section.querySelector('.stg-sec-h')!.append(button);
  }
  const paintModified = (s: Settings) => {
    for (const { host, keys, defaults, tools } of items) {
      const changed = keys.some((key, i) => JSON.stringify(preferenceValue(s, key, siteOrder)) !== defaults[i]);
      if (changed) host.dataset.modified = 'true';
      else delete host.dataset.modified;
      tools.hidden = !changed;
    }
    sheet.refresh();
  };
  paintDeps();
  paintModified(s0);
  const panel: SettingsPanel = {
    sheet, sync(s) {
      enabledT.setAttribute('aria-checked', String(s.enabled));
      externalT.setAttribute('aria-checked', String(s.privacyExternal));
      updateInterval.set(String(s.updateInterval));
      historyT.setAttribute('aria-checked', String(s.searchHistory));
      poolCur = null;
      drawers.forEach((f) => f(s));
      paintPool(s);
      theme.set(s.theme);
      preview.setAttribute('aria-checked', String(s.hoverPreview));
      intro.setAttribute('aria-checked', String(s.intro));
      reduceM.setAttribute('aria-checked', String(s.reduceMotion));
      effects.setAttribute('aria-checked', String(s.uiEffects));
      if (!palSpeedIn.matches(':focus')) palSpeedIn.value = String(s.paletteSpeed);
      searchStyle.set(s.searchStyle);
      hideHotT.setAttribute('aria-checked', String(s.hideHotSearch));
      appT.setAttribute('aria-checked', String(s.appFeed));
      rankT.setAttribute('aria-checked', String(s.rerank));
      sponsorT.setAttribute('aria-checked', String(s.sponsorSkip));
      jumpT.setAttribute('aria-checked', String(s.danmakuJump));
      airT.setAttribute('aria-checked', String(s.danmakuAirborne));
      watch.setAttribute('aria-checked', String(s.watch));
      pages.set(REDESIGN_PAGES.filter(p => !s.pageOff.includes(p)));
      foot.setAttribute('aria-checked', String(s.footprint));
      wxT.setAttribute('aria-checked', String(s.weather));
      searchT.setAttribute('aria-checked', String(!s.homeHide.includes('search')));
      dateT.setAttribute('aria-checked', String(!s.homeHide.includes('date')));
      refreshT.setAttribute('aria-checked', String(!s.homeHide.includes('refresh')));
      tabRefreshT.setAttribute('aria-checked', String(s.tabRefresh));
      batchNavT.setAttribute('aria-checked', String(s.batchNav));
      batchRefreshT.setAttribute('aria-checked', String(s.batchRefresh));
      batchPrefetchT.setAttribute('aria-checked', String(s.batchPrefetch));
      batchAutoSizeT.setAttribute('aria-checked', String(s.batchAutoSize));
      if (!batchSizeIn.matches(':focus')) batchSizeIn.value = String(s.batchSize);
      batchOpts.toggleAttribute('data-collapsed', !s.batchNav);
      cardBits.set(shownCard(s.homeHide));
      order = normalizeHomeOrder(s.homeOrder);
      paintOrder();
      favD.setAttribute('aria-checked', String(s.favDirect));
      favCols.set(String(s.favColumns));
      wideT.setAttribute('aria-checked', String(s.wide));
      glowT.setAttribute('aria-checked', String(s.videoGlow));
      endRecsT.setAttribute('aria-checked', String(s.hideEndRecs));
      cornersT.setAttribute('aria-checked', String(s.playerCorners));
      rtxCompatT.setAttribute('aria-checked', String(s.rtxCompat));
      hdrEnhanceT.setAttribute('aria-checked', String(s.hdrEnhance));
      hdrStrengthS.set(s.hdrStrength);
      autoExtT.setAttribute('aria-checked', String(s.autoplayExt));
      autoW.setAttribute('aria-checked', String(s.autoWeb));
      webS.setAttribute('aria-checked', String(s.webScroll));
      videoProgressT.setAttribute('aria-checked', String(s.videoProgress));
      videoProgressModeS.set(s.videoProgressMode);
      watchHeaderHideT.setAttribute('aria-checked', String(s.watchHeaderHide));
      watchHdLayoutT.setAttribute('aria-checked', String(s.watchHdLayout));
      watchHdWidthS.set(String(s.watchHdWidth));
      watchHdTabS.set(s.watchHdTab);
      spdK.setAttribute('aria-checked', String(s.speedKeys));
      treeT.setAttribute('aria-checked', String(s.replyTree));
      msgT.setAttribute('aria-checked', String(s.msgRemind));
      adsT.setAttribute('aria-checked', String(s.hideAds));
      cols.set(String(s.cols));
      homeDefaultTab.set(s.homeDefaultTab);
      homeTextSize.set(String(s.homeTextSize));
      livePreviewT.setAttribute('aria-checked', String(s.liveHoverPreview));
      classicSources.set(s.classicSources);
      homeWidth.set(s.homeWidth);
      fontS.set(s.titleFont);
      monoT.setAttribute('aria-checked', String(s.monoNum));
      zoomS.set(String(s.zoom));
      radS.set(String(s.radius));
      cfsS.set(String(s.commentSize));
      opacityS.set(s.commentOpacity);
      accent.set(s.accent);
      glass.set(glassChoiceOf(s));
      hoverT.setAttribute('aria-checked', String(s.headHover));
      labelsT.setAttribute('aria-checked', String(s.headLabels));
      headerStaticT.setAttribute('aria-checked', String(s.headerStatic));
      feedLayout.set(s.feedLayout);
      dfsS.set(String(s.dynamicSize));
      feedAutoT.setAttribute('aria-checked', String(s.feedAutoRefresh));
      cmdKT.setAttribute('aria-checked', String(s.cmdK));
      searchCmdBtnT.setAttribute('aria-checked', String(!s.headHide.includes(SEARCH_COMMAND_ENTRY)));
      paintCdn(s);
      paintHead(s);
      if (!fontIn.matches(':focus')) fontIn.value = s.bodyFont;
      idD.setAttribute('aria-checked', String(s.idDrag));
      followListT.setAttribute('aria-checked', String(s.feedFollowList));
      kw.set(s.filters.keywords);
      ups.set(s.filters.ups);
      views.set(s.filters.minViews);
      dur.set(String(s.filters.minDuration));
      intensity.set(s.bg.intensity);
      wpBlur.set(clampWallpaperBlur(s.bg.blur));
      wpFit.set(s.bg.fit === 'contain' ? 'contain' : 'cover');
      wpRate.set(String(clampWallpaperRate(s.bg.rate)));
      wpRotate.set(s.bg.rotate ?? 'off');
      mode.set(s.bg.mode);
      paintSwatches(s);
      paintDeps();
      paintModified(s);
    },
  };
  return panel;
}
