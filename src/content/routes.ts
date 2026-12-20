/**
 * 页面分类：这是什么页面、属于哪一组重设计开关、当前是哪个视频。
 *
 * 只看地址（hostname / pathname / search），不读 DOM、不 import 其他模块（RedesignPage 是纯类型），
 * 每个谓词都接受 loc（默认 location），方便用 URL 表单测。
 * 新增或修改页面分类只改这里；ui/、pages/、background/ 不要再手写 hostname 正则判断"这是哪一页"。
 * 功能内部的子路径判断（如投票页 /vote/h5、分区 /c/、空间页子 tab）留在各自功能模块里。
 * 例外：MAIN 世界脚本（public/*.js、autoplay-ext.ts）无法 import 本模块，只能内联。
 */
import type { RedesignPage } from '../shared/settings';

/** 换皮类型：播放页 / 搜索页 / 其他接管页（空间、番剧、专栏、动态…）/ 直播间 / 活动页（仅顶栏与播放器） */
export type SkinKind = 'watch' | 'search' | 'page' | 'live' | 'festival';
/** 详情页类型：图文 / 单条动态 / 专栏 / 番剧播放 */
export type DetailKind = 'opus' | 'dyn' | 'read' | 'bangumi';

/** 可选语言前缀，如 /zh-cn/、/en/ */
const LOC = '(?:[a-z]{2}(?:-[A-Za-z]{2,4})?/)?';
/** 谓词只需要地址的这三项；测试里可以传 URL 或普通对象 */
export type Address = Pick<Location, 'hostname' | 'pathname' | 'search'>;

/** Firefox 的隔离内容脚本具有独立的全局对象，框架判定使用当前页面的 Window。 */
const top = (): boolean => window.top === window;
const host = (h: string) => (loc: Address = location): boolean => loc.hostname === h;

const WWW = host('www.bilibili.com');

/** 首页；/tv/ 是电视剧频道，虽然长得像语言前缀 */
export const isHome = (loc: Address = location): boolean =>
  WWW(loc) && /^\/(?!tv(?:\/|$))(?:[a-z]{2}(?:-[A-Za-z]{2,4})?\/?)?(?:index\.html)?$/.test(loc.pathname);
/** 播放页：/video/BV… /video/av… /list/ml… /list/watchlater /list/数字 */
export const isWatch = (loc: Address = location): boolean =>
  WWW(loc) && /^\/(?:[a-z]{2}(?:-[A-Za-z]{2,4})?\/)?(?:video\/(?:BV|av)|list\/(?:ml\d|watchlater|\d))/i.test(loc.pathname);
export const isSearch = host('search.bilibili.com');
export const isCoursePage = (loc: Address = location): boolean =>
  host('mall.bilibili.com')(loc) && /^\/lesson\/(list|play)\/?$/.test(loc.pathname);
/** 直播间（live.bilibili.com/房间号），只在顶层；活动页里嵌的房间不管 */
export const isLive = (loc: Address = location): boolean =>
  host('live.bilibili.com')(loc) && /^\/\d+\/?$/.test(loc.pathname) && top();
export const isLiveHome = (loc: Address = location): boolean =>
  host('live.bilibili.com')(loc) && loc.pathname === '/' && top();
/** 活动页 / 专题页（/festival/…）：仅顶层生效顶栏与播放器修改，不改活动页主体 */
export const isFestival = (loc: Address = location): boolean =>
  WWW(loc) && new RegExp(`^/${LOC}festival(?:/|$)`).test(loc.pathname) && top();
/** 映间不接管的 www 子路径：活动页、专题页等 */
const SKIP = /^\/(?:[a-z]{2}(?:-[A-Za-z]{2,4})?\/)?(?:blackboard|correspond|v\/topic|festival|bnj|ssr)/;
/** 除首页、播放页外的 B 站页面（空间、番剧、动态、历史、专栏、稍后再看…），只在顶层 */
export const isPage = (loc: Address = location): boolean =>
  /^(www|space|t)\.bilibili\.com$/.test(loc.hostname) && !SKIP.test(loc.pathname) && top();
export const isMessage = (loc: Address = location): boolean => host('message.bilibili.com')(loc) && top();
export const isHistory = (loc: Address = location): boolean =>
  WWW(loc) && /^\/(?:account\/)?history\/?$/.test(loc.pathname) && top();
export const isFeed = (loc: Address = location): boolean => host('t.bilibili.com')(loc) && /^\/?$/.test(loc.pathname) && top();

/** 空间页：返回 [完整匹配, mid, 子页]；只接管默认与自建收藏夹。 */
const SPACE = new RegExp(`^/${LOC}(\\d+)(?:/(video|upload/(?:video|opus|article|audio)|dynamic|article|opus|audio|favlist|upload))?/?$`);
export function spaceMatch(loc: Address = location): RegExpMatchArray | null {
  if (!host('space.bilibili.com')(loc)) return null;
  const match = loc.pathname.match(SPACE);
  const ftype = match?.[2] === 'favlist' ? new URLSearchParams(loc.search).get('ftype') : null;
  if (ftype && ftype !== 'create') return null;
  return match;
}
/** 空间页里由映间整页接管的路径（原生空间子页切到这些路径时要整页跳转，保留原生收藏夹等除外） */
const SPACE_APP = new RegExp(`^/${LOC}(\\d+)(?:/(video|upload/(?:video|opus|article|audio)|dynamic|article|opus|audio|upload))?/?$`);
export const isSpaceAppPath = (loc: Address = location): boolean => host('space.bilibili.com')(loc) && SPACE_APP.test(loc.pathname);

const DETAIL = new RegExp(`^/${LOC}(opus/\\d|read/cv\\d|bangumi/play/(?:ep|ss)\\d)`);
/** 详情页：返回类型，不是详情页返回 null */
export function detailKind(loc: Address = location): DetailKind | null {
  const p = loc.pathname;
  if (host('t.bilibili.com')(loc) && /^\/\d+\/?$/.test(p)) return 'dyn';
  if (!WWW(loc)) return null;
  const m = p.match(DETAIL);
  return m ? (m[1].startsWith('opus') ? 'opus' : m[1].startsWith('read') ? 'read' : 'bangumi') : null;
}

/** 链接里带 ?margin=off 表示这一页要用原版 */
export const offByUrl = (loc: Address = location): boolean => new URLSearchParams(loc.search).get('margin') === 'off';

/** 当前地址对应设置里的哪一组「重设计」开关；没有对应开关的页面返回 undefined */
export function redesignPage(loc: Address = location): RedesignPage | undefined {
  if (isHome(loc)) return 'home';
  const detail = detailKind(loc);
  if (isWatch(loc) || isFestival(loc) || detail === 'bangumi') return 'watch';
  if (isLive(loc) || isLiveHome(loc)) return 'live';
  if (isFeed(loc) || detail === 'dyn' || detail === 'opus') return 'feed';
}

/** 普通视频页当前的 BV 号与分 P（p 参数必须是正整数）；番剧、列表页等返回 null */
export function currentVideo(loc: Address = location): { bvid: string; part: number; key: string } | null {
  const bvid = loc.pathname.match(/\/video\/(BV[0-9A-Za-z]{10})(?:\/|$)/)?.[1];
  const part = new URLSearchParams(loc.search).get('p') ?? '1';
  return WWW(loc) && bvid && /^[1-9]\d*$/.test(part) ? { bvid, part: Number(part), key: `${bvid}:${part}` } : null;
}

/** 播放器当前视频标识：普通视频页取路径 BV 号，活动页取 ?bvid=BV…（分 P 默认 1） */
export function playerVideoId(loc: Address = location): { bvid: string; part: number; key: string } | null {
  const plain = currentVideo(loc);
  if (plain) return plain;
  if (!isFestival(loc)) return null;
  const params = new URLSearchParams(loc.search);
  const bvid = params.get('bvid')?.match(/^(BV[0-9A-Za-z]{10})$/)?.[1];
  const part = params.get('p') ?? '1';
  return bvid && /^[1-9]\d*$/.test(part) ? { bvid, part: Number(part), key: `${bvid}:${part}` } : null;
}
