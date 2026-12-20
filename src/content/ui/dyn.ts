/**
 * Renders dynamic cards and their like, repost, and comment actions for the feed and personal space.
 * The author avatar and name share the destination resolved by the dynamic API adapter.
 */
import { watchProgress } from './card';
import { parseDurationText } from '../../shared/parse';
import { positiveId, type BiliId } from '../../shared/json';
import { castVote, dynCommentTarget, dynLike, dynReplies, dynReply, dynReplyLike, dynRepost, dynReserve, dynSubReplies, voteInfo, type Dyn, type DynText, type Reply, type VoteInfo } from '../api/dyn';
import { nav } from '../api/http';
import { fmtAgo, fmtCount, h, icon, ICONS, safeUrl } from '../dom';
import { laterButton } from './later-btn';
import { cardPlayButton } from './card-play';
import { openLightbox } from './lightbox';
import { decorateSendButton } from './send-button';
import { observeDynamicGlass } from './dynamic-glass';
import { commentTools } from './comment-tools';
import { toast } from './controls';

const img = (src: string, w: number, hgt?: number) => h('img', { src: src ? `${src}@${w}w${hgt ? `_${hgt}h_1c` : ''}.webp` : '', alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
const ext = { target: '_blank', rel: 'noopener' };
/** 动态卡 → 原始数据；屏蔽词变化时重新判断用 */
export const dynData = new WeakMap<Element, Dyn>();

function richText(text: string, parts?: DynText[], fallback?: string): (Node | string)[] {
  return parts?.length ? parts.map((part) => {
    if (part.pictures && fallback) {
      const pics = part.pictures;
      const link = h('a', { class: 'dy-picture-link', href: pics[0] || part.jump || fallback, ...ext }, part.text);
      link.addEventListener('click', e => {
        e.stopPropagation();
        if (!pics.length || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        openLightbox(pics, 0, link.getRootNode());
      });
      return link;
    }
    if (!part.emoji) return part.text;
    const emoji = h('img', { class: 'dy-emoji', src: part.emoji, alt: part.text, title: part.text,
      loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer',
      onerror: () => emoji.replaceWith(document.createTextNode(part.text)),
    });
    return emoji;
  }) : [text];
}

/** 动态卡：杂志式单栏。日期眉标 + 正文 + 媒体（视频横卡 / 图片网格 / 专栏）+ 等宽统计 */
export function dynCard(d: Dyn, nested = false, withAuthor = false): HTMLElement {
  const media: (Node | null)[] = [];
  if (d.video) {
    const link = h('a', { class: 'dy-video', href: `https://www.bilibili.com/video/${d.video.bvid}`, ...ext },
      h('span', { class: 'dy-vcover', 'data-bvid': d.video.bvid },
        img(d.video.cover, 480, 270),
        watchProgress(d.video.progress, parseDurationText(d.video.dur) ?? 0),
        d.badge ? h('span', { class: 'tag-charge' }, d.badge) : null,
        d.video.dur ? h('span', { class: 'dur' }, d.video.dur) : null),
      h('span', { class: 'dy-vbody' },
        h('span', { class: 'dy-vtitle' }, d.video.title),
        d.video.desc ? h('span', { class: 'dy-vdesc' }, d.video.desc) : null,
        h('span', { class: 'dy-vmeta' }, d.video.play ? `${d.video.play} 播放` : 'VIDEO')));
    media.push(h('div', { class: 'dy-media' }, link, cardPlayButton(d.video), laterButton(d.video.bvid)));
  }
  if (d.pics.length) {
    const n = Math.min(d.pics.length, 9);
    media.push(h('div', { class: `dy-pics n${n === 1 ? 1 : n <= 4 && n !== 3 ? 2 : 3}` },
      ...d.pics.slice(0, 9).map((p, i) => {
        // 点小图在页内打开图组查看器（GitHub #8）；中键 / Ctrl 点仍按链接新标签打开原图
        const a = h('a', { href: p, 'aria-label': `查看第 ${i + 1} 张图`, ...ext }, img(p, n === 1 ? 720 : 360, n === 1 ? undefined : 360),
          i === 8 && d.pics.length > 9 ? h('span', { class: 'dy-pics-more' }, `+${d.pics.length - 9}`) : null);
        a.addEventListener('click', (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); e.stopPropagation(); openLightbox(d.pics, i, a.getRootNode()); });
        return a;
      })));
  }
  if (d.article) {
    media.push(h('a', { class: 'dy-article', href: d.article.url, ...ext },
      d.article.cover ? img(d.article.cover, 320, 200) : null,
      h('span', {}, h('b', {}, d.article.title), h('span', {}, d.article.desc))));
  }
  if (d.live) {
    media.push(h('a', { class: 'dy-video dy-live', href: d.live.url, ...ext },
      h('span', { class: 'dy-vcover' }, img(d.live.cover, 480, 270), h('span', { class: `dy-livebadge${d.live.on ? ' on' : ''}` }, d.live.on ? '直播中' : '直播')),
      h('span', { class: 'dy-vbody' },
        h('span', { class: 'dy-vtitle' }, d.live.title || '开播了'),
        h('span', { class: 'dy-vmeta' }, d.live.meta || 'LIVE'))));
  }
  if (d.vote) media.push(voteCard(d));
  for (const link of [d.link, d.attachment]) {
    if (!link) continue;
    media.push(h('a', { class: 'dy-article', href: link.url, ...ext },
      link.cover ? img(link.cover, 320, 200) : null,
      h('span', {}, h('b', {}, link.title), h('span', {}, [link.kind, link.desc].filter(Boolean).join(' · ')))));
  }
  if (d.reserve) media.push(reserveCard(d));
  if (d.blocked) media.push(blockedCard(d));
  if (d.orig) {
    const original = h('div', { class: 'dy-orig' }, h('div', { class: 'dy-orig-by' }, `@${d.orig.author}`), dynCard(d.orig, true));
    observeDynamicGlass(original); media.push(original);
  }

  // 长文折叠（GitHub #8）：按字数 / 行数判断，不读布局
  const long = !!d.text && (d.text.length > 240 || d.text.split('\n').length > 8);
  const text = d.text ? h('p', { class: long ? 'dy-text fold' : 'dy-text' }, ...richText(d.text, d.richText, d.url)) : null;
  const more = long ? h('button', { type: 'button', class: 'dy-more', 'aria-expanded': 'false', onclick: (e: Event) => {
    e.stopPropagation();
    const on = text!.classList.toggle('fold');
    more!.textContent = on ? '展开全文' : '收起';
    more!.setAttribute('aria-expanded', String(!on));
  } }, '展开全文') : null;
  const body = h('div', { class: 'dy-body' },
    d.title ? h('h3', { class: 'dy-title' }, d.title) : null,
    text, more,
    ...media);
  const open = () => h('a', { class: 'dy-open', href: d.url, ...ext, title: '查看详情', 'aria-label': '查看详情' }, icon(ICONS.arrow));
  if (nested) return h('div', { class: 'dy nested' }, h('div', { class: 'dy-eyebrow' }, open()), body);
  const badgeEl = () => d.badge && !d.blocked?.charging ? h('span', { class: 'dy-charge-badge' }, d.badge) : null;
  // 动态首页：21st SocialPostCard 的作者行（头像 · 名字 · 时间/类型），空间页作者固定所以只留眉标
  // 头像和名字去作者的真实去向：剧集（如「镇魂街 第五季」）进番剧页而不是共用 mid 的个人空间
  const isSpace = /^https:\/\/space\.bilibili\.com\/\d+(?:[/?#]|$)/.test(d.authorUrl);
  const by = withAuthor ? h('div', { class: 'dy-by' },
    h('a', { class: 'dy-by-face', href: d.authorUrl, 'aria-label': isSpace ? `${d.author} 的个人空间` : `${d.author} 的主页`, ...ext }, h('img', { src: d.face ? `${d.face}@80w_80h_1c.webp` : '', alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' })),
    h('div', { class: 'dy-by-b' },
      h('a', { class: 'dy-by-name', href: d.authorUrl, ...ext }, d.author),
      h('div', { class: 'dy-eyebrow' }, h('span', {}, d.ts ? fmtAgo(d.ts) : d.time), h('span', { class: 'dy-kind' }, kindLabel(d)), badgeEl())),
    open()) : null;
  const el = h('article', { class: withAuthor ? 'dy with-by' : 'dy' },
    by ?? h('div', { class: 'dy-eyebrow' },
      h('span', {}, d.ts ? fmtAgo(d.ts) : d.time),
      h('span', { class: 'dy-kind' }, kindLabel(d)),
      badgeEl(),
      h('a', { class: 'dy-open', href: d.url, ...ext, title: '查看详情', 'aria-label': '查看详情' }, icon(ICONS.arrow))),
    body,
    actions(d));
  dynData.set(el, d);
  return el;
}

function blockedCard(d: Dyn): HTMLElement {
  const b = d.blocked!;
  const tag = b.charging ? h('span', { class: 'dy-blocked-tag' }, d.badge || '充电专属') : null;
  const detail = h('div', { class: 'dy-blocked-body' },
    h('div', { class: 'dy-blocked-head' }, tag, h('b', {}, b.title)),
    b.hint ? h('span', { class: 'dy-blocked-hint' }, b.hint) : null);
  const action = b.action && b.url && safeUrl(b.url)
    ? h('a', { class: 'dy-blocked-action', href: b.url, ...ext }, b.action, icon(ICONS.arrow))
    : null;
  return h('section', { class: b.charging ? 'dy-blocked is-charging' : 'dy-blocked', 'aria-label': b.title }, detail, action);
}

function reserveCard(d: Dyn): HTMLElement {
  const reserve = d.reserve!;
  const card = h('section', { class: 'dy-reserve', 'aria-label': '预约信息' });
  if (reserve.state === 1 || reserve.state === -1) {
    card.append(h('span', {}, reserve.state === 1 ? '原预约信息已删除' : '请在最新版哔哩哔哩客户端查看预约'));
    return card;
  }
  const description = h('span', { class: 'dy-reserve-desc' });
  const detail = h('a', { class: 'dy-reserve-detail', href: reserve.jump_url || d.url, ...ext },
    h('b', {}, reserve.title || '直播预约'), description);
  if (reserve.premiere?.cover) card.append(h('a', { class: 'dy-reserve-cover', href: reserve.jump_url || d.url, ...ext }, img(reserve.premiere.cover, 240, 150)));
  card.append(detail);
  const state = reserve.button;
  const status = h('span', { class: 'dy-reserve-status', role: 'status' });
  const updateDescription = () => { description.textContent = [reserve.badge_text, reserve.desc1?.text,
    reserve.desc2?.visible ? reserve.desc2.text : '', reserve.premiere?.online].filter(Boolean).join(' · '); };
  updateDescription();
  if (state?.type === 1) {
    card.append(h('a', { class: 'dy-reserve-action', href: reserve.jump_url || d.url, ...ext }, state.jump_style?.text || '查看详情'));
  } else if (state?.type === 2 && reserve.rid && (state.status === 1 || state.status === 2)) {
    const button = h('button', { class: 'dy-reserve-action', type: 'button' }) as HTMLButtonElement;
    const style = () => state.status === 2 ? state.check : state.uncheck;
    const render = () => {
      button.textContent = style()?.text || (state.status === 2 ? '已预约' : '预约');
      button.disabled = style()?.disable === 1;
      button.title = style()?.toast || '';
      button.setAttribute('aria-pressed', String(state.status === 2));
      updateDescription();
    };
    let busy = false;
    button.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (busy || button.disabled) return;
      const interactive = style()?.interactive;
      if (interactive && !confirm([interactive.popups, interactive.desc].filter(Boolean).join('\n') || '确认更改预约？')) return;
      busy = true; button.disabled = true; button.setAttribute('aria-busy', 'true'); status.textContent = '';
      try { status.textContent = await dynReserve(d.id, reserve); }
      catch (error) { status.textContent = (error as Error).message || '预约失败，请重试'; }
      finally { busy = false; button.removeAttribute('aria-busy'); render(); }
    });
    render(); card.append(button);
  }
  if (reserve.desc3?.text) {
    card.append(h('a', { class: 'dy-reserve-extra', href: reserve.desc3.jump_url || d.url, ...ext }, reserve.desc3.text));
  }
  card.append(status);
  return card;
}

/** 剩余时间：「剩 3 天」「剩 5 小时」，不到一小时也这么写 */
const voteRemaining = (endAt: number): string => {
  if (!endAt) return '';
  const left = endAt - Date.now();
  if (left <= 0) return '已结束';
  const days = Math.floor(left / 864e5);
  return days >= 1 ? `剩 ${days} 天` : `剩 ${Math.max(1, Math.floor(left / 36e5))} 小时`;
};

/**
 * 投票卡：列表接口只给投票 id，选项和票数走 /x/vote/vote_info，提交走 /x/vote/do_vote（都在 api/dyn.ts）。
 * 投过或已结束就显示结果；没登录点投票提示去登录；详情请求失败退化成指向 opus 页的链接卡。
 */
let voteCardCount = 0;
let pendingVoteViewer: Promise<BiliId | undefined> | undefined;
function voteViewer(): Promise<BiliId | undefined> {
  // 同一批卡片共用在途请求。后续批次重新确认账号，避免在长时间打开的动态页读到旧用户。
  pendingVoteViewer ??= nav(true)
    .then(user => user.isLogin ? positiveId(user.mid) : undefined)
    .finally(() => { pendingVoteViewer = undefined; });
  return pendingVoteViewer;
}

function voteCard(d: Dyn): HTMLElement {
  const group = `margin-vote-${++voteCardCount}`;
  const card = h('section', { class: 'dy-vote', 'aria-label': '投票', 'aria-busy': 'true' },
    h('span', { class: 'dy-vote-sk' }), h('span', { class: 'dy-vote-sk short' }));
  const fallback = () => {
    card.classList.add('is-fallback');
    card.removeAttribute('aria-busy');
    card.replaceChildren(h('a', { class: 'dy-article', href: d.url, ...ext },
      h('span', {}, h('b', {}, d.vote!.title || '投票'), h('span', {}, '投票 · 查看详情'))));
  };
  let account: BiliId | undefined;
  const load = async (mid?: BiliId) => { account = mid; render(await voteInfo(d.vote!.id, d.id, mid)); };
  const render = (info: VoteInfo) => {
    card.removeAttribute('aria-busy');
    card.classList.remove('is-fallback');
    const showResult = info.ended || info.myVotes.length > 0;
    card.dataset.state = info.ended ? 'ended' : showResult ? 'voted' : 'open';
    const total = info.options.reduce((sum, o) => sum + o.cnt, 0);
    const max = Math.max(0, ...info.options.map((o) => o.cnt));
    const status = h('span', { class: 'dy-vote-status', role: 'status' });
    const submit = h('button', { type: 'button', class: 'dy-vote-btn' }, '投票') as HTMLButtonElement;
    submit.disabled = true;
    const list = h('div', { class: 'dy-vote-opts', role: info.multi ? 'group' : 'radiogroup', 'aria-label': info.title || '投票选项' },
      ...info.options.map((o) => {
        const pct = total ? Math.round((o.cnt / total) * 100) : 0;
        const label = o.desc || `选项 ${o.idx}`;
        const input = h('input', { type: info.multi ? 'checkbox' : 'radio', name: group, value: o.idx,
          checked: o.mine || undefined, disabled: showResult || undefined, 'aria-label': label }) as HTMLInputElement;
        const row = h('label', { class: 'dy-vote-opt', 'data-mine': o.mine || undefined, 'data-max': showResult && o.cnt > 0 && o.cnt === max || undefined },
          input,
          h('span', { class: 'dy-vote-opt-text' }, o.img ? h('img', { src: o.img, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : null, label),
          showResult ? h('span', { class: 'dy-vote-bar', 'aria-hidden': 'true' }, h('span', { style: `width:${pct}%` })) : null,
          showResult ? h('span', { class: 'dy-vote-pct' }, `${pct}%`) : null);
        return row;
      }));
    let busy = false;
    const inputs = Array.from(list.querySelectorAll('input'));
    const picks = () => inputs.filter(input => input.checked).map(input => Number(input.value));
    const sync = () => {
      const count = picks().length;
      for (const input of inputs) {
        input.disabled = showResult || busy || (info.multi && !input.checked && count >= info.choiceCount);
        input.parentElement?.toggleAttribute('data-mine', input.checked);
      }
      submit.disabled = busy || !count || count > info.choiceCount;
    };
    list.addEventListener('change', sync);
    submit.addEventListener('click', async (e) => {
      e.stopPropagation();
      const choices = picks();
      if (busy || showResult || !choices.length || choices.length > info.choiceCount) return;
      busy = true; sync(); submit.setAttribute('aria-busy', 'true'); status.textContent = '';
      try {
        const mid = await voteViewer();
        if (!mid) { toast(card, '登录后才能投票'); return; }
        if (String(mid) !== String(account)) { await load(mid); toast(card, '账号已切换，请重新选择'); return; }
        if (info.endAt && info.endAt <= Date.now()) { render({ ...info, ended: true }); return; }
        render(await castVote(info, choices, mid)); toast(card, '投票成功');
      } catch (error) { status.textContent = (error as Error).message || '投票失败，请稍后重试'; }
      finally { busy = false; sync(); submit.removeAttribute('aria-busy'); }
    });
    const foot = h('div', { class: 'dy-vote-foot' },
      h('span', { class: 'dy-vote-time' }, info.ended ? '已结束' : voteRemaining(info.endAt)), status,
      showResult
        ? h('a', { class: 'dy-vote-btn is-link', href: d.url, ...ext }, info.myVotes.length && !info.ended ? '已投 · 查看详情' : '查看详情')
        : submit);
    const parts: (Node | null)[] = [
      h('div', { class: 'dy-vote-head' }, h('b', { class: 'dy-vote-title' }, info.title || d.vote!.title || '投票'),
        h('span', { class: 'dy-vote-meta' }, [info.multi ? `多选 · 最多 ${info.choiceCount} 项` : '', `${fmtCount(info.joinNum)} 人参与`].filter(Boolean).join(' · '))),
      info.desc ? h('p', { class: 'dy-vote-desc' }, info.desc) : null,
      list, foot,
    ];
    card.replaceChildren(...parts.filter((n): n is Node => !!n));
  };
  voteViewer().then(load).catch(fallback);
  return card;
}

function kindLabel(d: Dyn): string {
  if (d.orig) return 'REPOST';
  if (d.live) return 'LIVE';
  if (d.video) return 'VIDEO';
  if (d.article) return 'ARTICLE';
  if (d.pics.length) return 'PHOTO';
  if (d.blocked?.charging) return 'CHARGING';
  if (d.blocked) return 'NOTICE';
  return 'NOTE';
}

function replyRow(r: Reply, ownerMid: BiliId, type: number, oid: string, onReply: () => void): HTMLElement {
  const count = h('span', {}, fmtCount(r.like));
  const like = h('button', { class: 'dy-r-like', type: 'button', 'aria-label': '点赞评论', 'aria-pressed': String(r.liked) }, icon(ICONS.like), count);
  like.disabled = !/^\d+$/.test(r.rpid);
  like.addEventListener('click', async () => {
    if (like.disabled || like.hasAttribute('aria-busy')) return;
    like.setAttribute('aria-busy', 'true');
    const next = !r.liked;
    try {
      await dynReplyLike(type, oid, r.rpid, next);
      r.liked = next;
      r.like = Math.max(0, r.like + (next ? 1 : -1));
      like.setAttribute('aria-pressed', String(next));
      count.textContent = fmtCount(r.like);
    } catch (error) {
      const root = like.closest<HTMLElement>('.app');
      if (root) toast(root, `操作失败：${(error as Error).message}`);
    } finally { like.removeAttribute('aria-busy'); }
  });
  return h('div', { class: 'dy-r' },
    h('a', { class: 'dy-r-face', href: `https://space.bilibili.com/${r.mid}`, ...ext }, h('img', { src: r.face ? `${r.face}@64w_64h_1c.webp` : '', alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' })),
    h('div', { class: 'dy-r-b' },
      h('a', { class: 'dy-r-name', href: `https://space.bilibili.com/${r.mid}`, ...ext }, r.name),
      ownerMid && String(r.mid) === String(ownerMid) ? h('span', { class: 'dy-r-tag dy-r-up', 'aria-label': '动态作者' }, 'UP') : null,
      r.top ? h('span', { class: 'dy-r-tag dy-r-top' }, '置顶') : null,
      h('p', {}, ...richText(r.text, r.richText)),
      // 评论配图和正文图一样在页内打开查看器；中键 / Ctrl 点仍按链接新标签打开原图
      ...(r.pictures ?? []).map((url, i) => {
        const a = h('a', { href: url, 'aria-label': `查看评论第 ${i + 1} 张图`, ...ext }, img(url, 160));
        a.addEventListener('click', (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); e.stopPropagation(); openLightbox(r.pictures!, i, a.getRootNode()); });
        return a;
      }),
      h('span', { class: 'dy-r-meta' }, [fmtAgo(r.ts), r.location].filter(Boolean).join(' · '), like,
        h('button', { type: 'button', class: 'dy-r-reply', 'aria-label': `回复 ${r.name}`, onclick: onReply }, '回复'))));
}

/** 21st 嵌套回复的缩进与收起交互；B 站楼中楼按根评论分页，首次展开才请求。 */
function replyThread(r: Reply, type: number, oid: string, active: () => boolean, ownerMid: BiliId,
  onReply: (target: Reply, root: string, append: (reply: Reply | null, message: string, name: string) => void) => void): HTMLElement {
  const choose = (target: Reply) => onReply(target, r.rpid, append);
  const row = replyRow(r, ownerMid, type, oid, () => choose(r));
  const toggle = h('button', { type: 'button', class: 'dy-replies-toggle', 'aria-expanded': 'false' }, `展开 ${r.rcount} 条回复`);
  toggle.hidden = !r.rcount;
  const status = h('div', { class: 'dy-rempty', role: 'status' });
  const more = h('button', { type: 'button', class: 'dy-replies-more' }, '加载更多回复') as HTMLButtonElement;
  const list = h('div', { class: 'dy-sublist', hidden: '' }, status, more);
  const seen = new Set<string>();
  let page = 0, busy = false;
  const load = async () => {
    if (busy || !active()) return;
    busy = true; more.disabled = true; status.textContent = '加载中…';
    try {
      const result = await dynSubReplies(type, oid, r.rpid, page + 1);
      if (!active()) return;
      page++;
      for (const reply of result.list) {
        if (seen.has(reply.rpid)) continue;
        seen.add(reply.rpid); list.insertBefore(replyRow(reply, ownerMid, type, oid, () => choose(reply)), status);
      }
      status.textContent = seen.size ? '' : '暂无回复';
      more.textContent = '加载更多回复';
      if (!result.more) {
        if (more.matches(':focus')) toggle.focus();
        more.remove();
      }
    } catch (err) {
      if (!active()) return;
      status.textContent = `回复加载失败：${(err as Error).message}`;
      more.textContent = '重试加载回复';
    } finally { busy = false; more.disabled = false; }
  };
  more.addEventListener('click', () => void load());
  const append = (reply: Reply | null, message: string, name: string) => {
    if (!active()) return;
    if (!page && r.rcount) void load();
    if (!reply || !seen.has(reply.rpid)) {
      if (reply) seen.add(reply.rpid);
      list.insertBefore(reply ? replyRow(reply, ownerMid, type, oid, () => choose(reply))
        : h('div', { class: 'dy-r mine' }, h('div', { class: 'dy-r-b' }, h('b', {}, `我 回复 @${name}`), h('p', {}, message))), status);
    }
    r.rcount++; toggle.hidden = false; toggle.textContent = '收起回复'; toggle.setAttribute('aria-expanded', 'true'); list.hidden = false;
    status.textContent = '';
    if (!page && r.rcount === 1) more.hidden = true;
  };
  toggle.addEventListener('click', () => {
    const open = list.hidden;
    list.hidden = !open; toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? '收起回复' : `展开 ${r.rcount} 条回复`;
    if (open && !page) void load();
  });
  row.querySelector('.dy-r-b')!.append(toggle, list);
  return row;
}

/**
 * 动态卡底部互动条（v0.50，B 站评论建议：点赞、转发、评论不用跳详情页）。
 * 赞：直接切换；转发：卡片里展开一句话输入框，点「转发」才发出；评论：卡片里展开热门评论 + 输入框，
 * 评论参考 21st cnippet-dev Collapsible：页内展开/收起，保留已读内容和草稿，按需分页。
 */
function actions(d: Dyn): HTMLElement {
  const bar = h('div', { class: 'dy-stat dy-acts' });
  const wrap = h('div', { class: 'dy-foot' }, bar);
  const say = (t: string) => { const tip = h('span', { class: 'dy-tip', role: 'status' }, t); bar.querySelector('.dy-tip')?.remove(); bar.append(tip); setTimeout(() => tip.remove(), 2400); };
  // 转发
  const fwd = h('button', { type: 'button', class: 'dy-act', 'aria-expanded': 'false' }, `转发 ${fmtCount(d.stat.forward)}`);
  let fwdBox: HTMLElement | null = null;
  fwd.addEventListener('click', (e) => {
    e.stopPropagation();
    if (fwdBox) { fwdBox.remove(); fwdBox = null; fwd.setAttribute('aria-expanded', 'false'); return; }
    closeCmt();
    const ta = h('textarea', { class: 'dy-in', rows: '2', maxlength: '233', placeholder: '说点什么（可留空）' }) as HTMLTextAreaElement;
    const send = h('button', { type: 'button', class: 'dy-send' }, '转发');
    send.addEventListener('click', async () => {
      send.setAttribute('disabled', '');
      try {
        await dynRepost(d.id, ta.value.trim());
        d.stat.forward++; fwd.textContent = `转发 ${fmtCount(d.stat.forward)}`;
        fwdBox?.remove(); fwdBox = null; fwd.setAttribute('aria-expanded', 'false'); say('已转发');
      } catch (err) { send.removeAttribute('disabled'); say(`转发失败：${(err as Error).message}`); }
    });
    fwdBox = h('div', { class: 'dy-box' }, ta, h('div', { class: 'dy-box-foot' }, send));
    wrap.append(fwdBox); fwd.setAttribute('aria-expanded', 'true'); ta.focus();
  });
  // 评论
  const canCmt = !!d.id;
  const cmt = canCmt
    ? h('button', { type: 'button', class: 'dy-act', 'aria-expanded': 'false' }, `评论 ${fmtCount(d.stat.comment)}`)
    : d.url ? h('a', { class: 'dy-cmt', href: `${d.url}#comment`, ...ext, title: '查看评论' }, `评论 ${fmtCount(d.stat.comment)}`) : h('span', {}, `评论 ${fmtCount(d.stat.comment)}`);
  let cmtBox: HTMLElement | null = null;
  let commentGen = 0;
  function closeCmt(): void { if (cmtBox) cmtBox.hidden = true; if (canCmt) cmt.setAttribute('aria-expanded', 'false'); }
  if (canCmt) cmt.addEventListener('click', (e) => {
    e.stopPropagation();
    if (cmtBox) {
      if (!cmtBox.hidden) closeCmt();
      else { fwdBox?.remove(); fwdBox = null; fwd.setAttribute('aria-expanded', 'false'); cmtBox.hidden = false; cmt.setAttribute('aria-expanded', 'true'); }
      return;
    }
    const gen = ++commentGen;
    fwdBox?.remove(); fwdBox = null; fwd.setAttribute('aria-expanded', 'false');
    const status = h('div', { class: 'dy-rempty', role: 'status' });
    const list = h('div', { class: 'dy-rlist' });
    const ta = h('textarea', { class: 'dy-in', rows: '1', maxlength: '1000', placeholder: '发一条友善的评论', 'aria-label': '发表评论' }) as HTMLTextAreaElement;
    const send = h('button', { type: 'button', class: 'dy-send', disabled: '' }, '发布') as HTMLButtonElement;
    let replyTo: { target: Reply; root: string; append: (reply: Reply | null, message: string, name: string) => void } | null = null;
    const replyLabel = h('span');
    const clearReply = () => { replyTo = null; replyContext.hidden = true; ta.placeholder = '发一条友善的评论'; };
    const replyContext = h('div', { class: 'dy-reply-context', hidden: '' }, replyLabel,
      h('button', { type: 'button', class: 'dy-reply-cancel', onclick: () => { clearReply(); ta.focus({ preventScroll: true }); } }, '取消回复'));
    const chooseReply = (target: Reply, root: string, append: (reply: Reply | null, message: string, name: string) => void) => {
      replyTo = { target, root, append }; replyLabel.textContent = `回复 @${target.name}`; replyContext.hidden = false;
      ta.placeholder = `回复 @${target.name}`; ta.focus();
    };
    const tools = commentTools(ta, say);
    let posting = false;
    const post = async () => {
      const msg = ta.value.trim();
      if ((!msg && !tools.hasPictures()) || posting || send.disabled || !d.cmtType || !d.cmtOid) return;
      const target = replyTo;
      posting = true; tools.el.disabled = true; send.disabled = true; send.setAttribute('aria-busy', 'true'); send.dataset.marginSending = '';
      try {
        const fields = await tools.fields(msg);
        if (!fields || gen !== commentGen || !cmtBox?.isConnected) return;
        const reply = await dynReply(d.cmtType!, d.cmtOid!, msg, target ? { root: target.root, parent: target.target.rpid } : undefined, fields);
        if (gen !== commentGen || !cmtBox.isConnected) return;
        tools.clear();
        if (ta.value.trim() === msg && replyTo === target) { ta.value = ''; clearReply(); }
        d.stat.comment++; cmt.textContent = `评论 ${fmtCount(d.stat.comment)}`;
        status.textContent = '';
        if (target) target.append(reply, msg, target.target.name);
        else list.prepend(reply ? replyThread(reply, d.cmtType!, d.cmtOid!, () => gen === commentGen && !!cmtBox?.isConnected, d.mid, chooseReply)
          : h('div', { class: 'dy-r mine' }, h('div', { class: 'dy-r-b' }, h('b', {}, '我'), h('p', {}, msg))));
      } catch (err) { say(`发布失败：${(err as Error).message}`); }
      finally { posting = false; tools.el.disabled = false; send.disabled = false; send.removeAttribute('aria-busy'); delete send.dataset.marginSending; }
    };
    send.addEventListener('click', post);
    ta.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && ev.keyCode !== 229) { ev.preventDefault(); post(); } });
    const more = h('button', { type: 'button', class: 'dy-comment-more', hidden: '' }, '加载更多评论') as HTMLButtonElement;
    const collapse = h('button', { type: 'button', class: 'dy-comment-collapse', onclick: () => {
      closeCmt();
      cmt.focus({ preventScroll: true });
      const rect = cmt.getBoundingClientRect();
      if (rect.top < 88 || rect.bottom > window.innerHeight) {
        cmt.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
    } }, icon(ICONS.top), '收起评论');
    cmtBox = h('div', { class: 'dy-box dy-cbox', id: `dy-comments-${d.id}`, role: 'region', 'aria-label': `${d.author} 的动态评论` },
      replyContext, h('div', { class: 'dy-box-row' }, ta, send), tools.el, list, status, h('div', { class: 'dy-comment-footer' }, more, collapse));
    cmt.setAttribute('aria-controls', cmtBox.id);
    wrap.append(cmtBox); cmt.setAttribute('aria-expanded', 'true');
    observeDynamicGlass(cmtBox);
    decorateSendButton(send);
    let pn = 0, loading = false;
    const seen = new Set<string>();
    const load = async () => {
      if (loading) return;
      loading = true; more.disabled = true; status.textContent = '加载中…';
      try {
        const target = await dynCommentTarget(d);
        if (!target) throw new Error('暂时无法读取此动态的评论，请稍后重试');
        if (gen !== commentGen || !cmtBox?.isConnected) return;
        send.disabled = posting;
        const result = await dynReplies(target.type, target.oid, 8, pn + 1);
        if (gen !== commentGen || !cmtBox?.isConnected) return;
        pn++;
        for (const reply of result.list) if (!seen.has(reply.rpid)) {
          seen.add(reply.rpid); list.append(replyThread(reply, target.type, target.oid, () => gen === commentGen && !!cmtBox?.isConnected, d.mid, chooseReply));
        }
        status.textContent = seen.size ? '' : '还没有评论'; more.hidden = !result.more; more.textContent = '加载更多评论';
      } catch (err) {
        if (gen === commentGen && cmtBox?.isConnected) { status.textContent = `评论加载失败：${(err as Error).message}`; more.hidden = false; more.textContent = '重试加载评论'; }
      } finally { loading = false; more.disabled = false; }
    };
    more.addEventListener('click', () => { void load(); });
    void load();
  });
  // 赞
  const like = h('button', { type: 'button', class: 'dy-act dy-like', 'aria-pressed': String(!!d.liked) }, `赞 ${fmtCount(d.stat.like)}`);
  like.addEventListener('click', async (e) => {
    e.stopPropagation();
    const on = !d.liked;
    like.setAttribute('disabled', '');
    try {
      await dynLike(d.id, on);
      d.liked = on; d.stat.like += on ? 1 : -1;
      like.setAttribute('aria-pressed', String(on)); like.textContent = `赞 ${fmtCount(d.stat.like)}`;
    } catch (err) { say(`操作失败：${(err as Error).message}`); }
    like.removeAttribute('disabled');
  });
  bar.append(fwd, cmt, like);
  return wrap;
}
