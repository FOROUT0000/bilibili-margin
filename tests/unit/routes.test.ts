import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  currentVideo, detailKind, isFeed, isFestival, isHistory, isHome, isLive, isLiveHome, isMessage, isPage, isSearch,
  isSpaceAppPath, isWatch, offByUrl, playerVideoId, redesignPage, spaceMatch, type Address,
} from '../../src/content/routes';

const at = (url: string): Address => new URL(url);
function stubFrame(embedded = false): void {
  const topWindow = { get top() { return this; } };
  vi.stubGlobal('window', embedded ? { top: topWindow } : topWindow);
  vi.stubGlobal('top', topWindow);
}
beforeEach(() => stubFrame());
afterEach(() => vi.unstubAllGlobals());

describe('routes：首页 / 播放 / 搜索', () => {
  it('首页识别，带语言前缀、index.html 也算，/tv/ 频道不算', () => {
    expect(isHome(at('https://www.bilibili.com/'))).toBe(true);
    expect(isHome(at('https://www.bilibili.com/zh-cn/index.html'))).toBe(true);
    expect(isHome(at('https://www.bilibili.com/en/'))).toBe(true);
    expect(isHome(at('https://www.bilibili.com/tv/'))).toBe(false);
    expect(isHome(at('https://www.bilibili.com/video/BV1xx411c7mD'))).toBe(false);
  });

  it('播放页：BV / av / 列表 / 稍后再看 / 收藏夹列表', () => {
    for (const p of ['/video/BV1xx411c7mD', '/video/av170001/', '/zh-cn/video/BV1xx411c7mD?p=2', '/list/ml1234', '/list/watchlater', '/list/123456'])
      expect(isWatch(at('https://www.bilibili.com' + p)), p).toBe(true);
    for (const p of ['/video/', '/list/', '/videolist/BV1xx411c7mD'])
      expect(isWatch(at('https://www.bilibili.com' + p)), p).toBe(false);
    expect(isWatch(at('https://space.bilibili.com/video/BV1xx411c7mD'))).toBe(false);
  });

  it('搜索页只看主机', () => {
    expect(isSearch(at('https://search.bilibili.com/all?kw=x'))).toBe(true);
    expect(isSearch(at('https://www.bilibili.com/search?kw=x'))).toBe(false);
  });
});

describe('routes：顶层框架限制', () => {
  it('直播间 / 动态 / 消息 / 历史在顶层为真', () => {
    expect(window).not.toBe(globalThis);
    expect(isLive(at('https://live.bilibili.com/12345'))).toBe(true);
    expect(isLiveHome(at('https://live.bilibili.com/'))).toBe(true);
    expect(isFeed(at('https://t.bilibili.com/'))).toBe(true);
    expect(isMessage(at('https://message.bilibili.com/'))).toBe(true);
    expect(isHistory(at('https://www.bilibili.com/account/history'))).toBe(true);
    expect(isHistory(at('https://www.bilibili.com/history/'))).toBe(true);
  });

  it('iframe 里嵌的页面不算（活动页里的直播间等）', () => {
    stubFrame(true);
    expect(isLive(at('https://live.bilibili.com/12345'))).toBe(false);
    expect(isLiveHome(at('https://live.bilibili.com/'))).toBe(false);
    expect(isFeed(at('https://t.bilibili.com/'))).toBe(false);
    expect(isMessage(at('https://message.bilibili.com/'))).toBe(false);
    expect(isHistory(at('https://www.bilibili.com/history/'))).toBe(false);
    expect(isPage(at('https://www.bilibili.com/v/popular/all'))).toBe(false);
  });

  it('isPage 排除活动 / 专题页，isFestival 仅在顶层识别活动页', () => {
    expect(isPage(at('https://www.bilibili.com/v/popular/all'))).toBe(true);
    expect(isPage(at('https://t.bilibili.com/123'))).toBe(true);
    expect(isPage(at('https://www.bilibili.com/blackboard/activity.html'))).toBe(false);
    expect(isPage(at('https://www.bilibili.com/festival/2026x'))).toBe(false);
    expect(isPage(at('https://live.bilibili.com/1'))).toBe(false);
    expect(isFestival(at('https://www.bilibili.com/festival/genshinbilibilionly?bvid=BV1aDCXzcE9K'))).toBe(true);
    expect(isFestival(at('https://www.bilibili.com/zh-cn/festival/2026x'))).toBe(true);
    expect(isFestival(at('https://www.bilibili.com/video/BV1xx411c7mD'))).toBe(false);
    stubFrame(true);
    expect(isFestival(at('https://www.bilibili.com/festival/2026x'))).toBe(false);
  });
});

describe('routes：空间页', () => {
  it('spaceMatch 返回 mid 与子页', () => {
    expect(spaceMatch(at('https://space.bilibili.com/12345'))?.slice(1)).toEqual(['12345', undefined]);
    expect(spaceMatch(at('https://space.bilibili.com/12345/video'))?.[2]).toBe('video');
    expect(spaceMatch(at('https://space.bilibili.com/zh-cn/12345/upload/opus/'))?.[2]).toBe('upload/opus');
    expect(spaceMatch(at('https://space.bilibili.com/12345/favlist'))).not.toBeNull();
    expect(spaceMatch(at('https://space.bilibili.com/12345/favlist?ftype=collect'))).toBeNull();
    expect(spaceMatch(at('https://space.bilibili.com/12345/favlist?ftype=create'))?.[2]).toBe('favlist');
    expect(spaceMatch(at('https://space.bilibili.com/12345/favlist?ftype=other'))).toBeNull();
    expect(spaceMatch(at('https://space.bilibili.com/12345/some/other'))).toBeNull();
    expect(spaceMatch(at('https://www.bilibili.com/12345'))).toBeNull();
  });

  it('isSpaceAppPath 只认整页接管的路径', () => {
    expect(isSpaceAppPath(at('https://space.bilibili.com/12345/dynamic'))).toBe(true);
    expect(isSpaceAppPath(at('https://space.bilibili.com/12345/upload/video'))).toBe(true);
    expect(isSpaceAppPath(at('https://space.bilibili.com/12345/opus'))).toBe(true);
    expect(isSpaceAppPath(at('https://space.bilibili.com/12345/article'))).toBe(true);
    expect(isSpaceAppPath(at('https://space.bilibili.com/12345/audio'))).toBe(true);
    expect(isSpaceAppPath(at('https://space.bilibili.com/12345/favlist'))).toBe(false);
    expect(isSpaceAppPath(at('https://www.bilibili.com/12345/dynamic'))).toBe(false);
  });
});

describe('routes：详情页与设置分组', () => {
  it('detailKind', () => {
    expect(detailKind(at('https://t.bilibili.com/9876543210'))).toBe('dyn');
    expect(detailKind(at('https://t.bilibili.com/9876543210/'))).toBe('dyn');
    expect(detailKind(at('https://www.bilibili.com/opus/123456'))).toBe('opus');
    expect(detailKind(at('https://www.bilibili.com/read/cv12345'))).toBe('read');
    expect(detailKind(at('https://www.bilibili.com/bangumi/play/ep12345'))).toBe('bangumi');
    expect(detailKind(at('https://www.bilibili.com/bangumi/play/ss12345'))).toBe('bangumi');
    expect(detailKind(at('https://www.bilibili.com/video/BV1xx411c7mD'))).toBeNull();
    expect(detailKind(at('https://www.bilibili.com/opus/'))).toBeNull();
  });

  it('redesignPage 把地址映射到设置里的开关', () => {
    expect(redesignPage(at('https://www.bilibili.com/'))).toBe('home');
    expect(redesignPage(at('https://www.bilibili.com/video/BV1xx411c7mD'))).toBe('watch');
    expect(redesignPage(at('https://www.bilibili.com/bangumi/play/ep12345'))).toBe('watch');
    expect(redesignPage(at('https://www.bilibili.com/festival/genshinbilibilionly?bvid=BV1aDCXzcE9K'))).toBe('watch');
    expect(redesignPage(at('https://live.bilibili.com/123'))).toBe('live');
    expect(redesignPage(at('https://t.bilibili.com/'))).toBe('feed');
    expect(redesignPage(at('https://t.bilibili.com/123'))).toBe('feed');
    expect(redesignPage(at('https://www.bilibili.com/opus/123'))).toBe('feed');
    // 专栏、空间、消息、历史没有单独的开关
    expect(redesignPage(at('https://www.bilibili.com/read/cv123'))).toBeUndefined();
    expect(redesignPage(at('https://space.bilibili.com/123'))).toBeUndefined();
    expect(redesignPage(at('https://message.bilibili.com/'))).toBeUndefined();
  });
});

describe('routes：视频与原版开关', () => {
  it('currentVideo 只认普通视频页和正整数分 P', () => {
    expect(currentVideo(at('https://www.bilibili.com/video/BV1xx411c7mD'))).toEqual({ bvid: 'BV1xx411c7mD', part: 1, key: 'BV1xx411c7mD:1' });
    expect(currentVideo(at('https://www.bilibili.com/video/BV1xx411c7mD/?p=3'))).toEqual({ bvid: 'BV1xx411c7mD', part: 3, key: 'BV1xx411c7mD:3' });
    expect(currentVideo(at('https://www.bilibili.com/video/BV1xx411c7mD?p=0'))).toBeNull();
    expect(currentVideo(at('https://www.bilibili.com/video/BV1xx411c7mD?p=abc'))).toBeNull();
    expect(currentVideo(at('https://www.bilibili.com/list/watchlater?bvid=BV1xx411c7mD'))).toBeNull();
    expect(currentVideo(at('https://www.bilibili.com/bangumi/play/ep123'))).toBeNull();
  });

  it('playerVideoId 额外支持活动页 ?bvid= 参数', () => {
    expect(playerVideoId(at('https://www.bilibili.com/video/BV1xx411c7mD'))).toEqual({ bvid: 'BV1xx411c7mD', part: 1, key: 'BV1xx411c7mD:1' });
    expect(playerVideoId(at('https://www.bilibili.com/festival/genshinbilibilionly?bvid=BV1aDCXzcE9K'))).toEqual({ bvid: 'BV1aDCXzcE9K', part: 1, key: 'BV1aDCXzcE9K:1' });
    expect(playerVideoId(at('https://www.bilibili.com/festival/genshinbilibilionly?bvid=BV1aDCXzcE9K&p=2'))).toEqual({ bvid: 'BV1aDCXzcE9K', part: 2, key: 'BV1aDCXzcE9K:2' });
    expect(playerVideoId(at('https://www.bilibili.com/festival/2026x'))).toBeNull();
    expect(playerVideoId(at('https://www.bilibili.com/list/watchlater?bvid=BV1xx411c7mD'))).toBeNull();
  });

  it('offByUrl', () => {
    expect(offByUrl(at('https://www.bilibili.com/?margin=off'))).toBe(true);
    expect(offByUrl(at('https://www.bilibili.com/video/BV1xx411c7mD?a=1&margin=off#x'))).toBe(true);
    expect(offByUrl(at('https://www.bilibili.com/?margin=on'))).toBe(false);
  });
});
