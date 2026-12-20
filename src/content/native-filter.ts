/**
 * Applies configured filtering to native Bilibili cards by marking matching nodes with
 * data-margin-filtered="native". CSS handles visibility so the native framework retains the nodes.
 */
import { onSettingsChange, type Settings } from '../shared/settings';
import { FilterRuntime } from './filter-runtime';
import type { FilterTarget } from './filter';
import { parseCountText, parseDurationText } from '../shared/parse';
import { cachedTags, ensureTags } from './tags';
import type { SkinKind } from './routes';

/**
 * 原生页面（搜索 / 播放页推荐 / 热门排行 / 番剧）的屏蔽词过滤器。
 * 只给命中的卡片加 data-margin-filtered="native"，隐藏交给 global.css；绝不删除 B 站节点。
 * 原生卡片能可靠拿到标题和 UP 主；播放量、时长解析不到时按未知放行。
 * 直播间没有原生推荐卡片，不在这里处理。
 */
type NativeKind = Exclude<SkinKind, 'live' | 'festival'>;

interface NativeRule {
  root: string;
  item: string;
  title: string;
  author?: string;
  views?: string;
  duration?: string;
}

const RULES: Record<NativeKind, NativeRule[]> = {
  watch: [{
    root: '.right-container, .recommend-list-v1',
    item: '.video-page-card-small, .video-card, .rec-video-card, .bili-video-card',
    title: '.title, .video-name, .bili-video-card__info--tit',
    author: '.upname, .up-name, .bili-video-card__info--author, .name',
    views: '.video-stat, .playinfo, .bili-video-card__stats--item:first-child',
    duration: '.duration, .dur, .bili-video-card__stats__duration',
  }],
  search: [{
    root: '.search-content, .video-list, #search-content',
    item: '.bili-video-card, .video-list-item, .search-page-video',
    title: '.bili-video-card__info--tit, .title, h3',
    author: '.bili-video-card__info--author, .up-name, .upname',
    views: '.bili-video-card__stats--item:first-child, .video-stat, .playinfo',
    duration: '.bili-video-card__stats__duration, .duration, .dur',
  }],
  page: [{
    root: '.popular-video-container, .rank-list, .bangumi-list, .video-list',
    item: '.video-card, .rank-item, .bili-video-card, .video-list-item',
    title: '.video-name, .title, .info .title, .bili-video-card__info--tit',
    author: '.up-name, .upname, .bili-video-card__info--author, .name',
    views: '.video-stat, .playinfo, .bili-video-card__stats--item:first-child',
    duration: '.duration, .dur, .length, .bili-video-card__stats__duration',
  }],
};

const textOf = (el: Element, selector?: string): string => {
  if (!selector) return '';
  return (el.querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
};

function targetOfNative(el: Element, rule: NativeRule): FilterTarget | null {
  const title = textOf(el, rule.title);
  if (!title) return null; // 标题都读不到就不猜
  const videoHref = el.querySelector<HTMLAnchorElement>('a[href*="/video/"]')?.href ?? '';
  const author = textOf(el, rule.author) || null;
  const space = el.querySelector<HTMLAnchorElement>('a[href*="space.bilibili.com/"]')?.href;
  const mid = space?.match(/space\.bilibili\.com\/(?:\d+\/)?(\d+)/)?.[1];
  const bvid = /\/video\/(BV[0-9A-Za-z]+)/.exec(videoHref)?.[1];
  return {
    title,
    author,
    mid: mid ?? null,
    views: parseCountText(textOf(el, rule.views)),
    duration: parseDurationText(textOf(el, rule.duration)),
    bvid,
    tags: cachedTags(bvid),
  };
}

const hasFilters = (s: Settings): boolean =>
  s.filters.keywords.length > 0 || s.filters.ups.length > 0 || s.filters.minViews > 0 || s.filters.minDuration > 0;

export function startNativeFilter(kind: NativeKind, settings: Settings): () => void {
  let current = settings;
  const filter = new FilterRuntime(settings);
  let marked = new Set<HTMLElement>();
  let scanT = 0;
  let active = false;
  let routeTimer = 0;
  let href = location.href;
  /** 本次页面生命周期内已经请求过标签的 bvid，避免失败后反复扫描打接口 */
  const requested = new Set<string>();

  const clearMarks = () => {
    for (const el of marked) if (el.getAttribute('data-margin-filtered') === 'native') el.removeAttribute('data-margin-filtered');
    marked.clear();
  };

  const scan = () => {
    scanT = 0;

    // 同一张卡可能同时命中内外层选择器：只处理最外层
    const found = new Map<HTMLElement, NativeRule>();
    for (const rule of RULES[kind]) {
      for (const root of document.querySelectorAll(rule.root)) {
        if (root.parentElement?.closest(rule.root)) continue;
        for (const el of root.querySelectorAll<HTMLElement>(rule.item)) {
          if (!found.has(el)) found.set(el, rule);
        }
      }
    }
    const next = new Set<HTMLElement>();
    const missingBvids: string[] = [];

    for (const [el, rule] of found) {
      let parent = el.parentElement;
      while (parent && !found.has(parent)) parent = parent.parentElement;
      if (parent) continue;
      if (el.closest('#margin-root, #margin-watch-top, #margin-bg, #margin-aside')) continue;
      const target = targetOfNative(el, rule);
      if (!target) continue;
      // 关键词也要能命中视频标签：缺标签时本轮合批补拉一次，回来后再扫描并标记
      if (current.filters.keywords.length && target.bvid && !target.tags && !requested.has(target.bvid)) {
        requested.add(target.bvid);
        missingBvids.push(target.bvid);
      }
      if (filter.allows(target)) {
        if (el.getAttribute('data-margin-filtered') === 'native') el.removeAttribute('data-margin-filtered');
      } else {
        if (el.getAttribute('data-margin-filtered') !== 'native') el.setAttribute('data-margin-filtered', 'native');
        next.add(el);
      }
    }
    if (missingBvids.length) {
      void Promise.all(missingBvids.map((b) => ensureTags(b))).then(() => schedule());
    }
    for (const el of marked) {
      if (!next.has(el) && el.getAttribute('data-margin-filtered') === 'native') el.removeAttribute('data-margin-filtered');
    }
    marked = next;
  };

  const schedule = () => { if (active && !scanT) scanT = window.setTimeout(scan, 140); };
  const checkRoute = () => {
    if (location.href === href) return;
    href = location.href;
    schedule();
  };

  const rootSelector = RULES[kind].map((rule) => rule.root).join(', ');
  const observer = new MutationObserver((records) => {
    if (scanT) return; // The scheduled scan covers the final state of this batch too.
    // 只看 childList：自己写 data-margin-filtered 属于 attributes，观察它会造成死循环
    // 评论、弹幕等区域更新不影响视频过滤；同时覆盖列表的延迟挂载与整块替换。
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      if (r.target instanceof Element && typeof r.target.closest === 'function') {
        if (r.target.closest('.bpx-player-dm-wrap, .bpx-player-row-dm-wrap, .bili-danmaku-x-container, #chat-items')) continue;
        if (r.target.closest(rootSelector)) { schedule(); return; }
      }
      const lists = [r.addedNodes, r.removedNodes];
      for (let li = 0; li < 2; li++) {
        const list = lists[li];
        for (let j = 0; j < list.length; j++) {
          const node = list[j];
          if (node instanceof Element && (node.matches(rootSelector) || (node.firstElementChild && node.querySelector(rootSelector)))) {
            schedule();
            return;
          }
        }
      }
    }
  });
  const stopWatching = () => {
    active = false;
    observer.disconnect();
    clearTimeout(scanT); scanT = 0;
    clearInterval(routeTimer);
    removeEventListener('popstate', checkRoute);
    removeEventListener('hashchange', checkRoute);
    clearMarks();
  };
  const syncWatching = () => {
    const enabled = current.enabled && hasFilters(current);
    if (enabled && !active) {
      active = true;
      href = location.href;
      observer.observe(document.documentElement, { childList: true, subtree: true });
      addEventListener('popstate', checkRoute);
      addEventListener('hashchange', checkRoute);
      routeTimer = window.setInterval(checkRoute, 1500);
    } else if (!enabled && active) stopWatching();
    schedule();
  };

  const unsubscribe = onSettingsChange((next) => {
    const enabledChanged = next.enabled !== current.enabled;
    current = next;
    if (filter.update(next) || enabledChanged) syncWatching();
  });
  syncWatching();

  const dispose = () => {
    unsubscribe();
    stopWatching();
    document.removeEventListener('margin:page-dispose', dispose);
  };
  document.addEventListener('margin:page-dispose', dispose, { once: true });
  return dispose;
}
