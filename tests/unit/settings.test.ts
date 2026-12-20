import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  loadSettings, saveSettings, resetSettings, onSettingsChange, writeSettings, sanitizeSettings, normalizeHomeOrder, setSettingsMembership, replaceSettings,
  cleanFont, cleanHost, DEFAULTS, clampPaletteSpeed, redesignEnabled,
} from '../../src/shared/settings';

/** chrome.storage.local 的最小模拟：loadSettings / saveSettings 只用到 get(KEY) / set */
const store = new Map<string, unknown>();
const setChromeMock = () => {
  (globalThis as Record<string, unknown>).chrome = {
    storage: {
      local: {
        get: async (key: string) => (store.has(key) ? { [key]: store.get(key) } : {}),
        set: async (obj: Record<string, unknown>) => { for (const [k, v] of Object.entries(obj)) store.set(k, v); },
      },
      onChanged: { addListener: () => {} },
    },
  };
};

it('评论底色默认跟随主题，导入时保留全透明并拒绝非法值', () => {
  for (const value of [0, 55, 100]) expect(sanitizeSettings({ commentOpacity: value })?.commentOpacity).toBe(value);
  for (const value of [null, '80', 101, -10, 1.5]) expect(sanitizeSettings({ commentOpacity: value })?.commentOpacity).toBe(-1);
});

describe('settings 迁移（merge / loadSettings）', () => {
  it('旧版配色不再写回，仍保留主题与命令面板动画速度', async () => {
    store.set('margin:settings', { palette: 'mist', theme: 'dark', paletteSpeed: 125 });
    const saved = await saveSettings({ accent: 'blue' });
    expect(saved).toMatchObject({ theme: 'dark', paletteSpeed: 125, accent: 'blue' });
    expect(saved).not.toHaveProperty('palette');
  });
  it('后台保存失败后队列仍处理其他页面的 patch', async () => {
    const sendMessage = vi.fn(async request => ({ settings: await writeSettings(request) }));
    Object.assign(chrome, { runtime: { sendMessage } });
    vi.spyOn(chrome.storage.local, 'set').mockRejectedValueOnce(new Error('disk full'));
    const failure = expect(saveSettings({ theme: 'dark' })).rejects.toThrow('disk full');
    const next = saveSettings({ filters: { keywords: ['cats'] } });
    await failure;
    expect(await next).toMatchObject({ theme: 'auto', filters: { keywords: ['cats'] } });
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });

  it('退订时移除原始 settings 监听器', () => {
    const callbacks = new Set<Function>();
    Object.assign(chrome.storage.onChanged, {
      addListener: (cb: Function) => callbacks.add(cb),
      removeListener: (cb: Function) => callbacks.delete(cb),
    });
    const changed = vi.fn();
    const off = onSettingsChange(changed);
    const fire = () => callbacks.forEach(cb => cb({ 'margin:settings': { newValue: { theme: 'dark' } } }, 'local'));
    fire(); off(); fire();
    expect(changed).toHaveBeenCalledOnce();
    expect(callbacks.size).toBe(0);
  });
  it('并发 patch 按提交顺序合并最新的顶层及嵌套字段', async () => {
    await Promise.all([
      saveSettings({ theme: 'dark', filters: { ups: ['42'] }, bg: { shader: 'gate' } }),
      saveSettings({ privacyExternal: true, filters: { minViews: 20 }, bg: { mode: 'fixed' } }),
      saveSettings({ filters: { minViews: 25 } }),
    ]);
    expect(await loadSettings()).toMatchObject({
      theme: 'dark', privacyExternal: true, filters: { ups: ['42'], minViews: 25 }, bg: { shader: 'gate', mode: 'fixed' },
    });
  });
  it.each([true, false])('重置保留写入队列中最新的搜索历史开关 %s', async searchHistory => {
    await saveSettings({ searchHistory: !searchHistory });
    await Promise.all([saveSettings({ searchHistory, msgRemind: !DEFAULTS.msgRemind }), resetSettings()]);
    expect(await loadSettings()).toEqual({ ...DEFAULTS, searchHistory });
  });
  it('同一队列合并不同页面与列表成员，完整配置仍按原语义替换', async () => {
    await Promise.all([
      setSettingsMembership({ key: 'pageOff', item: 'live', included: true }),
      setSettingsMembership({ key: 'pageOff', item: 'watch', included: true }),
      setSettingsMembership({ key: 'homeHide', item: 'author', included: true }),
      setSettingsMembership({ key: 'homeHide', item: 'date', included: true }),
      setSettingsMembership({ key: 'headHide', item: '收藏', included: true }),
      setSettingsMembership({ key: 'headHide', item: '稍后', included: true }),
    ]);
    expect(await loadSettings()).toMatchObject({ pageOff: ['live', 'watch'], homeHide: ['date', 'author'], headHide: ['收藏', '稍后'] });
    await Promise.all((['follow', 'like', 'coin'] as const).map(item =>
      setSettingsMembership({ key: 'classicSources', item, included: false })));
    expect((await loadSettings()).classicSources).toEqual(['fav']);
    await expect(setSettingsMembership({ key: 'classicSources', item: 'fav', included: false })).rejects.toThrow();
    expect((await loadSettings()).classicSources).toEqual(['fav']);
    await setSettingsMembership({ key: 'pageOff', item: 'watch', included: false });
    expect((await loadSettings()).pageOff).toEqual(['live']);
    await replaceSettings({ ...DEFAULTS, pageOff: ['home'], homeOrder: normalizeHomeOrder(['feed', 'hero']) });
    expect(await loadSettings()).toMatchObject({ pageOff: ['home'], homeHide: [], headHide: [], homeOrder: ['feed', 'hero', 'dash', 'toolbar', 'footer'] });
  });

  it('拒绝队列里的无效成员，后续合法请求仍可写入', async () => {
    const rejected = writeSettings({ margin: 'settings', membership: { key: 'pageOff', item: 'unknown' as never, included: true } });
    const valid = setSettingsMembership({ key: 'pageOff', item: 'watch', included: true });
    await expect(rejected).rejects.toThrow('设置选项无效');
    expect((await valid).pageOff).toEqual(['watch']);
  });

  it('按页面重设计默认保持现状，保存和导入仅接受已知页面', async () => {
    expect((await loadSettings()).pageOff).toEqual([]);
    await saveSettings({ pageOff: ['home', 'feed'] });
    const settings = await loadSettings();
    expect(settings.pageOff).toEqual(['home', 'feed']);
    expect(redesignEnabled(settings, 'home')).toBe(false);
    expect(redesignEnabled(settings, 'feed')).toBe(false);
    expect(redesignEnabled(settings, 'live')).toBe(true);
    expect(redesignEnabled(settings, 'watch')).toBe(true);
    expect(sanitizeSettings({ pageOff: ['home', 'feed', 'home', '<script>'] })?.pageOff).toEqual(['home', 'feed']);
    expect(sanitizeSettings({ pageOff: 'home' })?.pageOff).toEqual([]);
    expect(redesignEnabled({ ...DEFAULTS, watch: false }, 'home')).toBe(true);
    expect(redesignEnabled({ ...DEFAULTS, watch: false }, 'watch')).toBe(false);
    expect(redesignEnabled({ ...DEFAULTS, enabled: false }, 'home')).toBe(false);
  });
  it('旧设置保留当前内容宽度，三档可保存和导入且非法值回落', async () => {
    expect((await loadSettings()).homeWidth).toBe('current');
    for (const homeWidth of ['current', 'compact', 'fluid'] as const) {
      await saveSettings({ homeWidth });
      expect((await loadSettings()).homeWidth).toBe(homeWidth);
      expect(sanitizeSettings({ homeWidth })?.homeWidth).toBe(homeWidth);
    }
    expect(sanitizeSettings({ homeWidth: '<style>' })?.homeWidth).toBe('current');
    expect(sanitizeSettings({ homeWidth: 1600 })?.homeWidth).toBe('current');
  });
  it('动态左侧关注列表默认显示，开关可保存与导入', async () => {
    expect((await loadSettings()).feedFollowList).toBe(true);
    expect((await saveSettings({ feedFollowList: false })).feedFollowList).toBe(false);
    expect(sanitizeSettings({ feedFollowList: false })?.feedFollowList).toBe(false);
    expect(sanitizeSettings({ feedFollowList: 'false' })?.feedFollowList).toBe(true);
  });
  it('播放器圆角默认保留，关闭和导入不影响全局圆角', async () => {
    expect((await loadSettings()).playerCorners).toBe(true);
    await saveSettings({playerCorners:false});
    expect(await loadSettings()).toMatchObject({playerCorners:false,radius:100});
    expect(sanitizeSettings({playerCorners:false})?.playerCorners).toBe(false);
    expect(sanitizeSettings({playerCorners:'false'})?.playerCorners).toBe(true);
  });
  it('播放页顶栏下滚自动隐藏默认关闭，仅接受显式布尔值', async () => {
    expect(DEFAULTS.watchHeaderHide).toBe(false);
    expect((await loadSettings()).watchHeaderHide).toBe(false);
    await saveSettings({ watchHeaderHide: true });
    expect((await loadSettings()).watchHeaderHide).toBe(true);
    expect(sanitizeSettings({ watchHeaderHide: true })?.watchHeaderHide).toBe(true);
    expect(sanitizeSettings({ watchHeaderHide: 'true' })?.watchHeaderHide).toBe(false);
  });
  it('视频进度悬浮窗默认关闭，保存和导入仅接受布尔值', async () => {
    expect(DEFAULTS.videoProgress).toBe(false);
    expect((await loadSettings()).videoProgress).toBe(false);
    await saveSettings({ videoProgress: true });
    expect((await loadSettings()).videoProgress).toBe(true);
    expect(sanitizeSettings({ videoProgress: true })?.videoProgress).toBe(true);
    expect(sanitizeSettings({ videoProgress: 'true' })?.videoProgress).toBe(false);
  });
  it('视频进度卡片默认悬浮，显示方式只接受悬浮 / 固定两档', async () => {
    expect(DEFAULTS.videoProgressMode).toBe('floating');
    expect((await loadSettings()).videoProgressMode).toBe('floating');
    await saveSettings({ videoProgressMode: 'docked' });
    expect((await loadSettings()).videoProgressMode).toBe('docked');
    expect(sanitizeSettings({ videoProgressMode: 'docked' })?.videoProgressMode).toBe('docked');
    expect(sanitizeSettings({ videoProgressMode: 'floating' })?.videoProgressMode).toBe('floating');
    expect(sanitizeSettings({ videoProgressMode: 'other' })?.videoProgressMode).toBe('floating');
    expect(sanitizeSettings({ videoProgressMode: true })?.videoProgressMode).toBe('floating');
  });
  it('播放页 HD 分栏布局及右侧栏宽度 / 默认标签默认关闭并校验合法枚举', async () => {
    expect(DEFAULTS).toMatchObject({ watchHdLayout: false, watchHdWidth: 400, watchHdTab: 'comments' });
    await saveSettings({ watchHdLayout: true, watchHdWidth: 440, watchHdTab: 'recommend' });
    expect(await loadSettings()).toMatchObject({ watchHdLayout: true, watchHdWidth: 440, watchHdTab: 'recommend' });
    expect(sanitizeSettings({ watchHdLayout: true, watchHdWidth: 360, watchHdTab: 'recommend' }))
      .toMatchObject({ watchHdLayout: true, watchHdWidth: 360, watchHdTab: 'recommend' });
    expect(sanitizeSettings({ watchHdLayout: 'yes', watchHdWidth: 999, watchHdTab: 'other' }))
      .toMatchObject({ watchHdLayout: false, watchHdWidth: 400, watchHdTab: 'comments' });
  });
  it('静态顶栏默认关闭，可保存并且只接受布尔值', async () => {
    expect(DEFAULTS.headerStatic).toBe(false);
    for (const [stored, expected] of [[undefined, false], ['true', false], [false, false], [true, true]] as const) {
      store.set('margin:settings', { headerStatic: stored });
      expect((await loadSettings()).headerStatic).toBe(expected);
      expect(sanitizeSettings({ headerStatic: stored })?.headerStatic).toBe(expected);
    }
    await saveSettings({ headerStatic: false });
    expect((await loadSettings()).headerStatic).toBe(false);
  });
  it('旧设置使用经典搜索，切换新版可以保存和重新载入', async () => {
    store.set('margin:settings', {});
    expect((await loadSettings()).searchStyle).toBe('classic');
    await saveSettings({ searchStyle: 'new' });
    expect((await loadSettings()).searchStyle).toBe('new');
    expect(sanitizeSettings({ searchStyle: 'classic', paletteSpeed: 200 })?.paletteSpeed).toBe(200);
    expect(sanitizeSettings({ searchStyle: 'unknown' })?.searchStyle).toBe('classic');
    expect(clampPaletteSpeed(Number.NaN)).toBe(100);
    expect(clampPaletteSpeed(999)).toBe(200);
  });
  beforeEach(() => { store.clear(); setChromeMock(); });
  it('动态菜单默认显示全部，开关可保存并兼容旧配置', async () => {
    expect((await loadSettings()).dynamicVideoOnly).toBe(false);
    expect((await saveSettings({ dynamicVideoOnly: true })).dynamicVideoOnly).toBe(true);
    expect((await loadSettings()).dynamicVideoOnly).toBe(true);
    expect(sanitizeSettings({ dynamicVideoOnly: 'true' })?.dynamicVideoOnly).toBe(false);
    expect(sanitizeSettings({ dynamicVideoOnly: true })?.dynamicVideoOnly).toBe(true);
  });

  it('空存储 → 全部默认值', async () => {
    const s = await loadSettings();
    expect(s).toEqual(DEFAULTS);
  });

  it.each([
    [undefined, ['follow', 'like', 'coin', 'fav']],
    [['fav', 'like'], ['like', 'fav']],
    [['coin', false, 'unknown', 'coin', 'follow'], ['follow', 'coin']],
    [[], ['follow', 'like', 'coin', 'fav']],
    [['unknown'], ['follow', 'like', 'coin', 'fav']],
    ['like', ['follow', 'like', 'coin', 'fav']],
  ])('老片回顾来源 %j 从存储和导入统一校验', async (classicSources, expected) => {
    store.set('margin:settings', { classicSources });
    expect((await loadSettings()).classicSources).toEqual(expected);
    expect(sanitizeSettings({ classicSources })?.classicSources).toEqual(expected);
  });

  it('首页直播预览必须明确开启，字号和默认分区独立保存', async () => {
    store.set('margin:settings', { liveHoverPreview: 'true', homeTextSize: 123, homeDefaultTab: 'unknown' });
    expect(await loadSettings()).toMatchObject({ liveHoverPreview: false, homeTextSize: 14, homeDefaultTab: 'rcmd' });
    const patch = { liveHoverPreview: true, homeTextSize: 16, homeDefaultTab: 'live' } as const;
    await saveSettings(patch);
    expect(await loadSettings()).toMatchObject(patch);
    expect(sanitizeSettings(patch)).toMatchObject(patch);
  });

  it('保存部分回顾来源后按标准顺序重新载入', async () => {
    await saveSettings({ classicSources: ['fav', 'like'] });
    expect((await loadSettings()).classicSources).toEqual(['like', 'fav']);
  });

  it('控件动效独立保存，旧设置默认开启，平面质感可导入', async () => {
    expect((await loadSettings()).uiEffects).toBe(true);
    expect(sanitizeSettings({ uiEffects: 'false' })?.uiEffects).toBe(true);
    const imported = sanitizeSettings({ uiEffects: false, glass: 'flat' })!;
    expect(imported).toMatchObject({ uiEffects: false, glass: 'flat', reduceMotion: false });
    await saveSettings(imported);
    expect(await loadSettings()).toMatchObject({ uiEffects: false, glass: 'flat', bg: DEFAULTS.bg });
  });

  it('弹幕建议默认关闭，导入和本地保存严格接受布尔值', async () => {
    expect(DEFAULTS.danmakuJump).toBe(false);
    expect(sanitizeSettings({ danmakuJump: 'true' })?.danmakuJump).toBe(false);
    expect(sanitizeSettings({ danmakuJump: true })?.danmakuJump).toBe(true);
    await saveSettings({ danmakuJump: true });
    expect((await loadSettings()).danmakuJump).toBe(true);
  });

  it('弹幕空降默认关闭，旧设置及导入严格接受布尔值', async () => {
    expect(DEFAULTS.danmakuAirborne).toBe(false);
    expect((await loadSettings()).danmakuAirborne).toBe(false);
    store.set('margin:settings', { danmakuAirborne: 'true' });
    expect((await loadSettings()).danmakuAirborne).toBe(false);
    expect(sanitizeSettings({ danmakuAirborne: 'true' })?.danmakuAirborne).toBe(false);
    expect(sanitizeSettings({ danmakuAirborne: true })?.danmakuAirborne).toBe(true);
    await saveSettings({ danmakuAirborne: true });
    expect((await loadSettings()).danmakuAirborne).toBe(true);
  });

  it('批次导航默认关闭、每批 12 条，条数导入时收敛到合法范围', async () => {
    expect(DEFAULTS.batchNav).toBe(false);
    expect(DEFAULTS.batchSize).toBe(12);
    expect(DEFAULTS.batchRefresh).toBe(true);
    expect(DEFAULTS.batchPrefetch).toBe(false);
    expect(sanitizeSettings({ batchPrefetch: true })?.batchPrefetch).toBe(true);
    expect(sanitizeSettings({ batchPrefetch: 'true' })?.batchPrefetch).toBe(false);
    expect(sanitizeSettings({ batchNav: 'true' })?.batchNav).toBe(false);
    expect(sanitizeSettings({ batchNav: true })?.batchNav).toBe(true);
    expect(sanitizeSettings({ batchSize: 1 })?.batchSize).toBe(1);
    expect(sanitizeSettings({ batchSize: 999 })?.batchSize).toBe(100);
  });

  it('自动批次默认开启，旧版自定义条数继续使用手动模式', async () => {
    expect(DEFAULTS.batchAutoSize).toBe(true);
    store.set('margin:settings', { batchSize: DEFAULTS.batchSize });
    expect((await loadSettings()).batchAutoSize).toBe(true);
    store.set('margin:settings', { batchSize: 8 });
    expect(await loadSettings()).toMatchObject({ batchSize: 8, batchAutoSize: false });
    await saveSettings({ batchAutoSize: true });
    expect(await loadSettings()).toMatchObject({ batchSize: 8, batchAutoSize: true });
    expect(sanitizeSettings({ batchSize: 8, batchAutoSize: 'true' })?.batchAutoSize).toBe(false);
    expect(sanitizeSettings({ batchSize: 8, batchAutoSize: true })?.batchAutoSize).toBe(true);
    expect(sanitizeSettings({ batchAutoSize: false })?.batchAutoSize).toBe(false);
  });

  it('RTX、HDR、热搜和动态设置使用默认值，合法设置可保存和导入', async () => {
    const defaults = {
      rtxCompat: false, hdrEnhance: false, hdrStrength: 'standard',
      hideHotSearch: false, dynamicSize: 16, feedAutoRefresh: false,
    };
    const valid = {
      rtxCompat: true, hdrEnhance: true, hdrStrength: 'vivid',
      hideHotSearch: true, dynamicSize: 20, feedAutoRefresh: true,
    } as const;
    expect(await loadSettings()).toMatchObject(defaults);
    expect(sanitizeSettings({})).toMatchObject(defaults);
    expect(sanitizeSettings(valid)).toMatchObject(valid);
    await saveSettings(valid);
    expect(await loadSettings()).toMatchObject(valid);
    for (const hdrStrength of ['soft', 'standard', 'vivid'] as const) {
      expect(sanitizeSettings({ hdrStrength })?.hdrStrength).toBe(hdrStrength);
    }
    for (const dynamicSize of [14, 16, 18, 20] as const) {
      expect(sanitizeSettings({ dynamicSize })?.dynamicSize).toBe(dynamicSize);
    }
  });

  it('存储和导入拒绝非布尔开关、非法档位与字符串字号', async () => {
    const invalid = {
      rtxCompat: 'true', hdrEnhance: 1, hdrStrength: 'strong',
      hideHotSearch: {}, dynamicSize: '18', feedAutoRefresh: 'false',
    };
    const defaults = {
      rtxCompat: false, hdrEnhance: false, hdrStrength: 'standard',
      hideHotSearch: false, dynamicSize: 16, feedAutoRefresh: false,
    };
    store.set('margin:settings', invalid);
    expect(await loadSettings()).toMatchObject(defaults);
    expect(sanitizeSettings(invalid)).toMatchObject(defaults);
    expect(sanitizeSettings({ dynamicSize: 15 })?.dynamicSize).toBe(16);
  });

  it('撤回的播放页评论布局选项不再导入或作为默认设置', () => {
    expect(DEFAULTS).not.toHaveProperty('watchComments');
    expect(DEFAULTS).not.toHaveProperty('commentInput');
    const s = sanitizeSettings({watchComments:'side',commentInput:'comfortable'});
    expect(s).not.toHaveProperty('watchComments');
    expect(s).not.toHaveProperty('commentInput');
  });

  it('新安装默认直接打开收藏夹，已有选择保留；列数枚举安全回落', async () => {
    expect(DEFAULTS.favDirect).toBe(true);
    store.set('margin:settings',{favDirect:false,favColumns:9});
    expect(await loadSettings()).toMatchObject({favDirect:false,favColumns:3});
    expect(sanitizeSettings({favColumns:4})).toMatchObject({favColumns:4});
  });

  it('强调色与玻璃设置默认沿用经典色并使用柔和效果，非法枚举回落',async () => {
    expect(DEFAULTS.accent).toBe('classic');expect(DEFAULTS.glass).toBe('soft');
    expect(sanitizeSettings({accent:'pink',glass:'liquid'})).toMatchObject({accent:'pink',glass:'liquid'});
    store.set('margin:settings',{accent:'bad',glass:'bad'});
    expect(await loadSettings()).toMatchObject({accent:'classic',glass:'soft'});
  });

  it('部分存储：给什么用什么，缺的补默认', async () => {
    store.set('margin:settings', { theme: 'dark', zoom: 110 });
    const s = await loadSettings();
    expect(s.theme).toBe('dark');
    expect(s.zoom).toBe(110);
    expect(s.radius).toBe(100);
    expect(s.filters.minViews).toBe(0);
  });

  it('枚举外字段回落默认：zoom / radius / commentSize / titleFont / theme', async () => {
    store.set('margin:settings', { zoom: 999, radius: 37, commentSize: 42, titleFont: 'wrong', theme: 'blue' });
    const s = await loadSettings();
    expect(s.zoom).toBe(100);
    expect(s.radius).toBe(100);
    expect(s.commentSize).toBe(14);
    expect(s.titleFont).toBe('serif');
    expect(s.theme).toBe('auto');
  });

  it('枚举内的合法值全部保留（0 是 radius 的合法值，不能被吞）', async () => {
    store.set('margin:settings', { radius: 0, commentSize: 17, zoom: 120, theme: 'light' });
    const s = await loadSettings();
    expect(s.radius).toBe(0);
    expect(s.commentSize).toBe(17);
    expect(s.zoom).toBe(120);
    expect(s.theme).toBe('light');
  });

  it('filters 深合并：只给 keywords 不会把 minViews 冲成 undefined', async () => {
    store.set('margin:settings', { filters: { keywords: ['屏蔽词'] } });
    const s = await loadSettings();
    expect(s.filters.keywords).toEqual(['屏蔽词']);
    expect(s.filters.minViews).toBe(0);
    expect(s.filters.minDuration).toBe(0);
  });

  it('bg 深合并 + 强度保持数值', async () => {
    store.set('margin:settings', { bg: { mode: 'fixed', shader: 'silk' } });
    const s = await loadSettings();
    expect(s.bg.mode).toBe('fixed');
    expect(s.bg.shader).toBe('silk');
    expect(s.bg.intensity).toBe(0.6);
  });

  it('homeHide 只保留认识的部件名', async () => {
    store.set('margin:settings', { homeHide: ['search', 'bogus', 'dur'] });
    expect((await loadSettings()).homeHide).toEqual(['search', 'dur']);
  });

  it('saveSettings 落盘并可回读，patch 不清掉其他字段', async () => {
    await saveSettings({ theme: 'light' });
    await saveSettings({ monoNum: false });
    const s = await loadSettings();
    expect(s.theme).toBe('light');
    expect(s.monoNum).toBe(false);
    expect(store.get('margin:settings')).toBeTruthy();
  });

  it('广告片段跳过默认关闭，仅显式布尔值开启，支持备份导入', async () => {
    expect((await loadSettings()).sponsorSkip).toBe(false);
    store.set('margin:settings', { sponsorSkip: 'true' });
    expect((await loadSettings()).sponsorSkip).toBe(false);
    await saveSettings({ sponsorSkip: true });
    expect((await loadSettings()).sponsorSkip).toBe(true);
    expect(sanitizeSettings({ sponsorSkip: true })?.sponsorSkip).toBe(true);
    expect(sanitizeSettings({ sponsorSkip: 'true' })?.sponsorSkip).toBe(false);
  });
});

describe('sanitizeSettings（导入备份的校验）', () => {
  beforeEach(() => { store.clear(); setChromeMock(); });

  it('非对象一律 null', () => {
    expect(sanitizeSettings(null)).toBeNull();
    expect(sanitizeSettings('xx')).toBeNull();
    expect(sanitizeSettings([1, 2])).toBeNull();
  });

  it('类型不对的字段丢弃、用默认值补齐，boolean 只收 boolean', () => {
    const s = sanitizeSettings({ enabled: 'yes', watch: false, radius: 150, commentSize: 'big' })!;
    expect(s.enabled).toBe(true);   // 默认
    expect(s.watch).toBe(false);    // 合法 boolean，保留
    expect(s.radius).toBe(150);
    expect(s.commentSize).toBe(14); // 字符串丢弃 → 默认
  });

  it('修复出坏数据后仍能走一次 save/load 往返', async () => {
    const s = sanitizeSettings({ theme: 'dark', junk: 'x' })!;
    await saveSettings(s);
    const back = await loadSettings();
    expect(back.theme).toBe('dark');
    expect((back as unknown as Record<string, unknown>).junk).toBeUndefined();
  });
});

describe('normalizeHomeOrder（首页板块排序）', () => {
  it('保留用户顺序，丢弃未知项，缺失板块按默认顺序补尾', () => {
    expect(normalizeHomeOrder(['feed', 'bogus', 'hero'])).toEqual(['feed', 'hero', 'dash', 'toolbar', 'footer']);
  });

  it('空 / 非数组 → 完全默认顺序', () => {
    expect(normalizeHomeOrder(undefined)).toEqual(['hero', 'dash', 'toolbar', 'feed', 'footer']);
    expect(normalizeHomeOrder('nope')).toEqual(['hero', 'dash', 'toolbar', 'feed', 'footer']);
  });

  it('重复项只算一次', () => {
    expect(normalizeHomeOrder(['feed', 'feed', 'hero'])).toEqual(['feed', 'hero', 'dash', 'toolbar', 'footer']);
  });
});

describe('cleanFont / cleanHost（拼进 CSS 和视频流的两个白名单）', () => {
  it('cleanFont：剥掉引号分号等危险字符，压缩空白，截断 64', () => {
    expect(cleanFont('Font";color:red')).toBe('Fontcolorred');
    expect(cleanFont('  a   b  ')).toBe('a b');
    expect(cleanFont('x'.repeat(80)).length).toBe(64);
    expect(cleanFont(42)).toBe('');
  });

  it('cleanHost：只认 bilivideo / akamaized，其他一律空', () => {
    expect(cleanHost('XY.Akamaized.net')).toBe('xy.akamaized.net');
    expect(cleanHost('cdn.bilivideo.com')).toBe('cdn.bilivideo.com');
    expect(cleanHost('evil.example.com')).toBe('');
    expect(cleanHost('a b.bilivideo.com')).toBe('');
    expect(cleanHost('')).toBe('');
  });
});
