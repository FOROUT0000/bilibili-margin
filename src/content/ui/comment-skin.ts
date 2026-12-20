/**
 * Comment section reskin (content script). Bilibili's native bili-comments is a lit component with nested open shadow roots, so
 * outer CSS cannot reach in: after locating key components, a constructed stylesheet is appended to each shadowRoot (--m-* variables inherited from html).
 * Also includes: nested reply conversation trees (sorted via CSS order, DOM untouched, compatible with the legacy comment section),
 * reply collapsing, Enter-to-send, and comment detail iframe theme sync.
 */
import { every } from '../sched';
import { loadSettings, onSettingsChange } from '../../shared/settings';
import { decorateSendButton } from './send-button';
// B 站原生评论（bili-comments，lit 组件，多层 open shadow root）外层 CSS 进不去：
// 找到关键组件后往它们的 shadowRoot 里追加一张样式表，变量从 html 继承（--m-*）。
const TAG_SKIN = `
  :host-context(html[data-margin-theme="light"]) .tag {
    color: #757575 !important;
    background-color: #f4f4f4 !important;
  }
  :host-context(html[data-margin-theme="dark"]) .tag {
    color: #939393 !important;
    background-color: #1e1e1e !important;
  }
`;

const SKINS: Record<string, string> = {
  'bili-comments-vote-card': `
    #duel { --option-color: var(--margin-duel-ink, var(--Pi10_u)); }
  `,
  'bili-comments-popup': `
    :host([data-margin-comment-detail]):host-context(html.margin-skin) #wrap,
    :host([data-margin-comment-detail]):host-context(html.margin-skin) #content { background: var(--m-surface) !important; color: var(--m-ink) !important; }
  `,
  'bili-comment-action-buttons-renderer': `
    #pubdate { width: auto !important; display: inline-flex; flex-wrap: wrap; gap: 8px; }
    :host-context(.margin-watch-hd-active) :has(> #pubdate) { display: flex; flex-wrap: wrap; align-items: center; row-gap: 4px; }
    :host-context(.margin-watch-hd-active) :is(button, bili-text-button, #reply) { white-space: nowrap; flex-shrink: 0; }
    :host-context(.margin-watch-hd-active) #pubdate { flex: 1 0 100%; min-width: 0; white-space: nowrap; flex-wrap: nowrap; gap: 4px; align-items: center; }
    :host-context(.margin-watch-hd-active) [data-margin-location-label] { overflow: hidden; text-overflow: ellipsis; }
    :host([data-margin-hd-actions]), :host([data-margin-hd-actions]) :has(> :is(#reply,#more,#pubdate)) {
      box-sizing:border-box; max-width:100% !important; min-width:0 !important; height:auto !important;
    }
    :host([data-margin-hd-actions]) :has(> :is(#reply,#more)) {
      display:flex; flex-wrap:wrap !important; align-items:center; row-gap:4px;
    }
    :host([data-margin-hd-actions]) :is(#more,#reply) {
      position:relative !important; inset:auto !important; flex:none; margin-inline:0 !important;
    }
    :host([data-margin-hd-actions]) #more { margin-inline-start:auto !important; visibility:visible; }
    :host([data-margin-hd-actions]) #pubdate { flex:1 0 100%; min-width:0; max-width:100%; overflow-wrap:anywhere; }
    :host([data-margin-hd-actions]) #reply:not([hidden]),
    :host([data-margin-hd-actions]) #reply:not([hidden]) button:not([hidden]) {
      display:inline-flex !important; visibility:visible !important; opacity:1 !important;
      flex:0 0 auto; align-items:center; min-height:24px; white-space:nowrap;
    }
    :host([data-margin-hd-actions]) #reply button { color:var(--m-muted, currentColor); }
    :host-context(.margin-watch-hd-active) #more { visibility: visible; }
    [data-margin-location-label] { color: var(--m-faint, #888); white-space: nowrap; font: inherit; }
    :host-context(html:not(.margin-skin)) [data-margin-location-label] { display: none !important; }
  `,
  'bili-comments-header-renderer': `
    :host-context(.margin-watch-hd-active) #navbar { flex-wrap: wrap; gap: 8px; }
    :host-context(.margin-watch-hd-active) #sort-actions { margin-left: 0 !important; }
    :host-context(.margin-watch-hd-active) #disabled-commentbox { min-width: 0; max-width: 100%; flex-wrap: wrap; }
    #navbar { align-items: center !important; margin: 0 0 20px !important; padding-top: 0 !important; }
    #title { display: flex !important; align-items: baseline !important; gap: 8px !important; }
    #title h2 { margin: 0 !important; font: 400 24px/1.2 var(--m-serif, serif) !important; letter-spacing: .04em !important; color: var(--m-ink) !important; }
    #count { font: 400 13px/1 var(--m-mono, monospace) !important; color: var(--m-faint) !important; margin: 0 !important; }
    #sort-actions { display: inline-flex !important; align-items: center !important; gap: 2px !important; margin-left: 20px !important; padding: 3px !important; border-radius: 999px !important; background: var(--m-chip) !important; box-shadow: var(--ring) !important; }
    #sort-actions .sort-div { display: none !important; }
    #sort-actions bili-text-button { display: inline-flex; align-items: center; height: 28px; padding: 0 14px; border-radius: 999px; font-size: 13px; color: var(--m-muted); --bili-text-button-color: var(--m-muted); --bili-text-button-hover-color: var(--m-ink); cursor: pointer; transition: background .2s, color .2s, box-shadow .2s; }
    #sort-actions bili-text-button:hover { color: var(--m-ink); }
    #sort-actions.hot bili-text-button:first-of-type, #sort-actions:not(.hot) bili-text-button:last-of-type { background: var(--m-surface); color: var(--m-ink); --bili-text-button-color: var(--m-ink); box-shadow: var(--ring), var(--sh-xs); }
    #disabled-commentbox #edit { border: 0 !important; border-radius: 14px !important; background: var(--m-chip) !important; box-shadow: var(--ring) !important; color: var(--m-muted) !important; }
    :host-context(.margin-watch-hd-active) #disabled-commentbox #edit { min-width: 0; overflow: hidden; }
    :host-context(.margin-watch-hd-active) #disabled-commentbox #edit :is(span, p) { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
    #disabled-commentbox #edit button { border-radius: 999px !important; }
  `,
  'bili-comment-box': `
    :host-context(.margin-watch-hd-active),
    :host-context(.margin-watch-hd-active) :is(#editor,#footer,#tools,bili-comment-rich-textarea) {
      box-sizing: border-box; min-width: 0 !important; max-width: 100% !important;
    }
    :host-context(.margin-watch-hd-active) :is(#tools,#footer) {
      flex-wrap: wrap !important; row-gap: 6px; height: auto !important; overflow: visible !important;
    }
    :host-context(.margin-watch-hd-active) #pub { flex-shrink: 0; margin-inline-start: auto; }
    #editor { background: var(--m-chip) !important; border: 0 !important; border-radius: 14px !important; box-shadow: var(--ring) !important; padding: 10px 14px !important; transition: box-shadow .2s, background .2s !important; }
    #editor:hover { background: color-mix(in srgb, var(--m-ink) 7%, transparent) !important; }
    #editor:focus-within, #editor.active { background: var(--m-surface) !important; box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--m-accent) 55%, transparent), var(--sh-xs) !important; }
    #footer .tool-btn { border-radius: 8px !important; }
    #pub button { border-radius: 999px !important; padding: 0 18px !important; }
  `,
  'bili-comment-rich-textarea': `
    :host-context(.margin-watch-hd-active) :is(#input,.brt-root,.brt-editor) {
      min-width: 0; max-width: 100%; box-sizing: border-box; overflow-wrap: anywhere;
    }
    #input, .brt-root, .brt-editor { background: transparent !important; color: var(--m-ink) !important; font-size:var(--margin-cfs,14px)!important;line-height:1.6!important; }
    :host-context(.margin-watch-hd-active) .brt-placeholder, :host-context(.margin-watch-hd-active) [data-placeholder]::before { max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .brt-placeholder, [data-placeholder]::before { color: var(--m-faint) !important; }
  `,
};

const done = new WeakSet<ShadowRoot>();
const watched = new WeakSet<ShadowRoot>();
let extra: Record<string, string> = {};
const sheets = new Map<string, CSSStyleSheet>();
const detailFrames = new Set<HTMLIFrameElement>();
const detailBound = new WeakSet<HTMLIFrameElement>();
let lifetime: AbortController | undefined;
// 使用弱引用，页面销毁时统一断开仍存活的子观察器，不延长离屏节点的生命周期。
const children = new Set<WeakRef<MutationObserver>>();
function observeChild(callback: MutationCallback): MutationObserver {
  const observer = new MutationObserver(callback);
  children.add(new WeakRef(observer));
  return observer;
}
const disposed = () => lifetime?.signal.aborted === true;

/** Native comment details are a same-origin iframe, outside the comment shadow tree. */
function syncDetailFrames(): void {
  if (disposed()) return;
  const theme = getComputedStyle(document.documentElement);
  for (const frame of detailFrames) {
    if (!frame.isConnected) { detailFrames.delete(frame); continue; }
    try {
      const doc = frame.contentDocument;
      if (!doc?.head || new URL(doc.URL).pathname !== '/blackboard/comment-detail.html') continue;
      let style = doc.getElementById('margin-comment-detail-theme');
      if (!style) {
        style = doc.createElement('style'); style.id = 'margin-comment-detail-theme';
        style.textContent = 'html,body{background:var(--bg1)!important;color:var(--text1)!important;color-scheme:var(--margin-detail-scheme)}body{min-height:100vh}';
        doc.head.append(style);
      }
      doc.documentElement.style.setProperty('--margin-detail-scheme', document.documentElement.dataset.marginTheme === 'dark' ? 'dark' : 'light');
      for (const name of ['--bg1', '--bg2', '--bg3', '--bg1_float', '--bg2_float', '--text1', '--text2', '--text3', '--line_light', '--line_regular', '--graph_bg_regular', '--graph_bg_thick']) {
        const value = theme.getPropertyValue(name).trim();
        if (value) doc.documentElement.style.setProperty(name, value, 'important');
      }
    } catch { /* A cross-origin navigation must remain outside this skin. */ }
  }
}

function bindDetailPopup(el: Element): void {
  if (el.localName !== 'bili-comments-popup') return;
  for (const frame of el.querySelectorAll<HTMLIFrameElement>('iframe')) {
    let url: URL; try { url = new URL(frame.src, location.href); } catch { continue; }
    if (url.origin !== location.origin || url.pathname !== '/blackboard/comment-detail.html') continue;
    if (!el.hasAttribute('data-margin-comment-detail')) el.setAttribute('data-margin-comment-detail', '');
    if (detailBound.has(frame)) continue;
    detailBound.add(frame); detailFrames.add(frame); frame.addEventListener('load', syncDetailFrames, { signal: lifetime?.signal });
    syncDetailFrames();
  }
}

function skinElement(el: Element, depth: number): void {
  bindDetailPopup(el);
  const sr = el.shadowRoot;
  if (!sr) return;
  const tag = el.tagName.toLowerCase();
  if (tag === 'bili-comment-box') sr.querySelectorAll<HTMLButtonElement>('#pub button').forEach(decorateSendButton);
  if (tag === 'bili-comment-action-buttons-renderer') {
    el.toggleAttribute('data-margin-hd-actions', document.documentElement.classList.contains('margin-watch-hd-active'));
    el.dispatchEvent(new Event('margin:read-comment-location', { bubbles: true, composed: true }));
    const text = el.getAttribute('data-margin-location') || '';
    const date = sr.querySelector('#pubdate');
    let label = sr.querySelector<HTMLElement>('[data-margin-location-label]');
    if (!text || !date) label?.remove();
    else {
      if (!label) { label = document.createElement('span'); label.setAttribute('data-margin-location-label', ''); date.append(label); }
      if (label.textContent !== text) label.textContent = text;
    }
  }
  if (tag === 'bili-comment-replies-renderer') watchReplies(sr);
  if (!done.has(sr)) {
    let s = sheets.get(tag);
    if (!s) {
      // tag 位于每条评论自己的嵌套 Shadow DOM；主题规则需要注入到包含它的那一层。
      s = new CSSStyleSheet();
      s.replaceSync((SKINS[tag] ?? '') + TAG_SKIN + (extra[tag] ?? ''));
      sheets.set(tag, s);
    }
    sr.adoptedStyleSheets = [...sr.adoptedStyleSheets, s];
    done.add(sr);
  }
  if (!watched.has(sr)) {
    watched.add(sr);
    // 只扫描新插入的子树；定时补扫仍负责发现已有节点迟延挂载的 shadow root。
    observeChild((records) => {
      if (disposed()) return;
      if (tag === 'bili-comment-box') sr.querySelectorAll<HTMLButtonElement>('#pub button').forEach(decorateSendButton);
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof Element && node.isConnected) skin(node, depth + 1);
        }
      }
    }).observe(sr, { childList: true, subtree: true });
  }
  // 评论项也是 Web Component，继续遍历所有 open shadow root，直到找到 tag 所在层级。
  skin(sr, depth + 1);
}

function skin(root: ParentNode, depth = 0): void {
  if (disposed() || depth > 6) return;
  if (root instanceof Element) skinElement(root, depth);
  for (const el of root.querySelectorAll<HTMLElement>('*')) skinElement(el, depth);
}

/** extra：按页面追加到某个组件皮肤后面的样式（详情页隐藏评论区重复的大标题） */
export function skinComments(more: Record<string, string> = {}): void {
  if (lifetime) return;
  const current = lifetime = new AbortController();
  const { signal } = current;
  const rootObservers = new Set<MutationObserver>();
  enterToSend(signal);
  extra = more;
  loadSettings().then((st) => { if (!signal.aborted) { treeOn = st.replyTree; run(); } }).catch(() => {});
  const stopSettings = onSettingsChange((st) => { if (st.replyTree !== treeOn) { treeOn = st.replyTree; retreeAll(); } });
  let observed: Element | null = null;
  let updateFrame = 0;
  const run = () => {
    if (signal.aborted) return;
    document.querySelectorAll('bili-comments, bili-comments-popup').forEach(bc => skin(bc));
    for (const ref of children) if (!ref.deref()) children.delete(ref);
    treeOld();
    const container = document.querySelector('#commentapp, #margin-hd-comments-slot > #comment, .comment-container');
    if (observed !== container) {
      for (const mo of rootObservers) mo.disconnect();
      rootObservers.clear();
      observed = container;
      if (!container) return;
      const mo = new MutationObserver(() => {
        if (!updateFrame) updateFrame = requestAnimationFrame(() => { updateFrame = 0; run(); });
      });
      mo.observe(container, { childList: true, subtree: true });
      rootObservers.add(mo);
    }
  };
  const portals = new MutationObserver(records => {
    for (const frame of detailFrames) if (!frame.isConnected) detailFrames.delete(frame);
    for (const r of records) for (const node of r.addedNodes) if (node instanceof Element) {
      const popups = node.matches('bili-comments-popup') ? [node] : [...node.querySelectorAll('bili-comments-popup')];
      for (const popup of popups) { skin(popup); requestAnimationFrame(() => { if (popup.isConnected) skin(popup); }); }
    }
  });
  const observePortals = () => { if (document.body) portals.observe(document.body, { childList: true }); };
  if (document.body) observePortals();
  else document.addEventListener('DOMContentLoaded', observePortals, { once: true, signal });
  const appearance = new MutationObserver(syncDetailFrames);
  appearance.observe(document.documentElement, { attributes: true, attributeFilter: ['data-margin-theme'] });
  // 新内容由局部观察器处理；已有节点稍后才挂 ShadowRoot 时再补扫。
  let n = 0;
  const stop = every(1000, () => {
    n++;
    if (n <= 5 || n % 5 === 0) run();
    if (n >= 90) stop();
  });
  document.addEventListener('margin:hd-comments', run, { signal });
  let pending = 0;
  const afterScroll = () => {
    clearTimeout(pending);
    pending = window.setTimeout(run, 400);
  };
  addEventListener('scroll', afterScroll, { passive: true, signal });
  document.addEventListener('scroll', e => {
    if (e.target instanceof Element && e.target.matches('.right-container-inner,.right-container,.playlist-container--right')
        && document.documentElement.classList.contains('margin-watch-hd-active')) afterScroll();
  }, { passive: true, capture: true, signal });
  document.addEventListener('margin:page-dispose', () => {
    current.abort();
    stopSettings(); stop();
    clearTimeout(pending); cancelAnimationFrame(updateFrame);
    for (const ref of children) ref.deref()?.disconnect();
    children.clear();
    portals.disconnect(); appearance.disconnect();
    for (const mo of rootObservers) mo.disconnect();
    rootObservers.clear(); detailFrames.clear(); treeRoots.clear(); treeLists.clear();
  }, { once: true, signal });
}

/**
 * 楼中楼对话树（v0.49，B 站评论建议，参考 BewlyCat 的回复美化；样式参考 21st klyv-ui Comment Thread：
 * 限深缩进 + 细引导线）。B 站展开后的楼中楼是按时间平铺的，每条 reply 的 data.parent 指向它回复的那条。
 * 不移动 DOM（lit 管着这些节点，挪了会乱）：容器改成 flex 列，用 CSS order 按深度优先排，
 * data-m-depth 控制缩进（最多 3 层），父评论不在当前页时按时间留在原位。
 */
let treeOn = true;
const TREE_CSS = `
  #expander-contents[hidden], #expander-contents[data-margin-replies-collapsed] { display: none !important; }
  #expander-contents { display: flex !important; flex-direction: column !important; }
  #expander-contents > #expander-footer { order: 99999 !important; }
  bili-comment-reply-renderer[data-m-depth] { --m-tl: color-mix(in srgb, var(--m-ink, #888) 18%, transparent); }
  bili-comment-reply-renderer[data-m-depth="1"] { margin-left: 4px; padding-left: 24px; background: linear-gradient(var(--m-tl), var(--m-tl)) 0 0 / 1px 100% no-repeat; }
  bili-comment-reply-renderer[data-m-depth="2"] { margin-left: 4px; padding-left: 52px; background: linear-gradient(var(--m-tl), var(--m-tl)) 0 0 / 1px 100% no-repeat, linear-gradient(var(--m-tl), var(--m-tl)) 28px 0 / 1px 100% no-repeat; }
  bili-comment-reply-renderer[data-m-depth="3"] { margin-left: 4px; padding-left: 80px; background: linear-gradient(var(--m-tl), var(--m-tl)) 0 0 / 1px 100% no-repeat, linear-gradient(var(--m-tl), var(--m-tl)) 28px 0 / 1px 100% no-repeat, linear-gradient(var(--m-tl), var(--m-tl)) 56px 0 / 1px 100% no-repeat; }
`;
let treeSheet: CSSStyleSheet | null = null;
const treeRoots = new Set<ShadowRoot>();
const treeSeen = new WeakSet<ShadowRoot>();
const retry = new WeakMap<ShadowRoot, number>();

function layout(sr: ShadowRoot): void {
  if (disposed() || !sr.host.isConnected) return;
  const reps = [...sr.querySelectorAll<HTMLElement & { data?: any }>('#expander-contents > bili-comment-reply-renderer')];
  if (!treeOn || reps.length < 2) {
    for (const r of reps) {
      if (r.style.order) r.style.removeProperty('order');
      if (r.dataset.mDepth !== undefined) delete r.dataset.mDepth;
    }
    return;
  }
  // 内容脚本在隔离世界里拿不到 lit 的 .data，只能读 DOM：作者名 + 正文开头的「回复 @某人 :」。
  // 父评论 = 在它之前、作者是「某人」的最近一条；没有前缀的是直接回复楼主（第 0 层）。
  const info = reps.map((r) => {
    const rs = r.shadowRoot;
    const ui = rs?.querySelector('bili-comment-user-info')?.shadowRoot;
    const name = (ui?.querySelector('#user-name')?.textContent ?? '').trim();
    const text = (rs?.querySelector('bili-rich-text')?.shadowRoot?.querySelector('#contents')?.textContent ?? '').trim();
    return { name, to: /^回复\s*@(.+?)\s*[:：]/.exec(text)?.[1]?.trim() ?? '' , ok: !!name && !!text };
  });
  if (info.some((x) => !x.ok)) {
    const t = (retry.get(sr) ?? 0) + 1;
    retry.set(sr, t);
    if (t <= 20) setTimeout(() => layout(sr), 150);
    return;
  }
  retry.delete(sr);
  nest(reps, info);
}

/** 按「回复 @名」把平铺的回复排成深度优先：CSS order + data-m-depth（最多 3 层），不动 DOM */
function nest(reps: HTMLElement[], info: { name: string; to: string }[]): void {
  const kids = new Map<number, number[]>();
  const tops: number[] = [];
  const lastAuthor = new Map<string, number>();
  info.forEach((x, i) => {
    // 先找父项再更新作者，保持「最近一条前置回复」的语义，包括回复自己。
    const p = x.to ? lastAuthor.get(x.to) : undefined;
    if (p === undefined) tops.push(i); else { const k = kids.get(p) ?? []; k.push(i); kids.set(p, k); }
    lastAuthor.set(x.name, i);
  });
  let n = 0;
  const stack = tops.map((i) => ({ i, d: 0 })).reverse();
  while (stack.length) {
    const { i, d } = stack.pop()!;
    const r = reps[i];
    const order = String(n++);
    if (r.style.order !== order) r.style.order = order;
    const depth = d ? String(Math.min(d, 3)) : undefined;
    if (depth === undefined) {
      if (r.dataset.mDepth !== undefined) delete r.dataset.mDepth;
    } else if (r.dataset.mDepth !== depth) r.dataset.mDepth = depth;
    const children = kids.get(i);
    if (children) for (let k = children.length - 1; k >= 0; k--) stack.push({ i: children[k], d: d + 1 });
  }
}

/**
 * 旧版评论区（v0.50）：B 站仍给一部分账号下发非 Web Components 的老评论（.reply-item / .sub-reply-list），
 * v0.49 的对话树只认 bili-comments，这些用户开了也没效果。老评论在普通 DOM 里，直接按同样规则排。
 */
const OLD_CSS = `
  .sub-reply-list[hidden], .sub-reply-list[data-margin-replies-collapsed], .sub-reply-list.m-tree[data-margin-replies-collapsed] { display: none !important; }
  .sub-reply-list.m-tree { display: flex !important; flex-direction: column !important; }
  .sub-reply-list.m-tree > :not(.sub-reply-item) { order: 99999 !important; }
  .sub-reply-item[data-m-depth] { --m-tl: color-mix(in srgb, var(--m-ink, #888) 18%, transparent); background-repeat: no-repeat !important; }
  .sub-reply-item[data-m-depth="1"] { margin-left: 4px !important; padding-left: 24px !important; background-image: linear-gradient(var(--m-tl), var(--m-tl)) !important; background-position: 0 0 !important; background-size: 1px 100% !important; }
  .sub-reply-item[data-m-depth="2"] { margin-left: 4px !important; padding-left: 52px !important; background-image: linear-gradient(var(--m-tl), var(--m-tl)), linear-gradient(var(--m-tl), var(--m-tl)) !important; background-position: 0 0, 28px 0 !important; background-size: 1px 100%, 1px 100% !important; }
  .sub-reply-item[data-m-depth="3"] { margin-left: 4px !important; padding-left: 80px !important; background-image: linear-gradient(var(--m-tl), var(--m-tl)), linear-gradient(var(--m-tl), var(--m-tl)), linear-gradient(var(--m-tl), var(--m-tl)) !important; background-position: 0 0, 28px 0, 56px 0 !important; background-size: 1px 100%, 1px 100%, 1px 100% !important; }
`;
const oldSeen = new WeakSet<Element>();
function treeOld(): void {
  const lists = document.querySelectorAll<HTMLElement>('.sub-reply-list');
  if (!lists.length) return;
  if (!document.getElementById('m-tree-old')) { const st = document.createElement('style'); st.id = 'm-tree-old'; st.textContent = OLD_CSS; document.head.append(st); }
  for (const l of lists) {
    if (oldSeen.has(l)) continue;
    oldSeen.add(l);
    treeLists.add(l);
    let raf = 0;
    const kick = () => { if (!raf && !disposed()) raf = requestAnimationFrame(() => { raf = 0; if (!disposed()) { layoutOld(l); replyCollapse(l); } }); };
    observeChild(kick).observe(l, { childList: true });
    kick();
  }
}
const treeLists = new Set<HTMLElement>();
function layoutOld(l: HTMLElement): void {
  const reps = [...l.querySelectorAll<HTMLElement>(':scope > .sub-reply-item')];
  if (!treeOn || reps.length < 2) {
    l.classList.remove('m-tree');
    for (const r of reps) {
      if (r.style.order) r.style.removeProperty('order');
      if (r.dataset.mDepth !== undefined) delete r.dataset.mDepth;
    }
    return;
  }
  l.classList.add('m-tree');
  nest(reps, reps.map((r) => {
    const name = (r.querySelector('.sub-user-name')?.textContent ?? '').trim();
    const text = (r.querySelector('.reply-content')?.textContent ?? '').trim();
    return { name, to: /^回复\s*@(.+?)\s*[:：]/.exec(text)?.[1]?.trim() ?? '' };
  }));
}

function watchReplies(sr: ShadowRoot): void {
  if (treeSeen.has(sr)) return;
  treeSeen.add(sr); treeRoots.add(sr);
  if (!treeSheet) { treeSheet = new CSSStyleSheet(); treeSheet.replaceSync(TREE_CSS); }
  sr.adoptedStyleSheets = [...sr.adoptedStyleSheets, treeSheet];
  let raf = 0;
  const kick = () => { if (!raf && !disposed()) raf = requestAnimationFrame(() => {
    raf = 0;
    if (disposed()) return;
    layout(sr);
    const contents = sr.querySelector<HTMLElement>('#expander-contents');
    if (contents) replyCollapse(contents);
  }); };
  observeChild(kick).observe(sr, { childList: true, subtree: true });
  kick();
}

const replyControls = new WeakMap<HTMLElement, HTMLButtonElement>();
/** 只折叠现有 DOM，保留原生分页、输入框和 lit 的节点归属。 */
function replyCollapse(list: HTMLElement): void {
  let button = replyControls.get(list);
  const adjacent = list.previousElementSibling;
  if (adjacent instanceof HTMLButtonElement && adjacent.classList.contains('margin-replies-toggle') && adjacent !== button) {
    button?.remove();
    button = adjacent;
    replyControls.set(list, button);
  }
  const hasReplies = !!list.querySelector(':scope > bili-comment-reply-renderer, :scope > .sub-reply-item');
  if (!hasReplies) { if (button) { button.hidden = true; button.style.display = 'none'; } return; }
  if (!button) {
    button = document.createElement('button');
    button.type = 'button'; button.className = 'margin-replies-toggle';
    button.style.cssText = 'display:block;position:static;margin:8px 0;padding:6px 12px;border:0;border-radius:999px;'
      + 'background:var(--m-surface,#fff);color:var(--m-muted,#666);font:500 12px/1.5 var(--m-sans,system-ui);cursor:pointer;scroll-margin-top:88px';
    button.addEventListener('click', (e) => {
      if (disposed()) return;
      e.preventDefault(); e.stopPropagation();
      const control = e.currentTarget as HTMLButtonElement;
      const target = control.nextElementSibling;
      if (!target?.matches('#expander-contents, .sub-reply-list')) return;
      const collapsed = target.toggleAttribute('data-margin-replies-collapsed');
      control.textContent = collapsed ? '展开回复' : '收起回复';
      control.setAttribute('aria-expanded', String(!collapsed));
      const rect = control.getBoundingClientRect();
      let scroller: HTMLElement | null = control.parentElement;
      while (scroller && scroller !== document.documentElement) {
        const overflow = getComputedStyle(scroller).overflowY;
        if ((overflow === 'auto' || overflow === 'scroll') && scroller.scrollHeight > scroller.clientHeight + 2) break;
        scroller = scroller.parentElement;
      }
      if (scroller && scroller !== document.documentElement) {
        const sr = scroller.getBoundingClientRect();
        if (rect.top < sr.top + 8) scroller.scrollTop = Math.max(0, scroller.scrollTop - (sr.top + 8 - rect.top));
        else if (rect.bottom > sr.bottom - 8) scroller.scrollTop += rect.bottom - (sr.bottom - 8);
      } else if (rect.top < 88) {
        scrollTo({ top: Math.max(0, rect.top + scrollY - 88), behavior: 'auto' });
      } else if (rect.bottom > innerHeight - 16) {
        scrollTo({ top: Math.max(0, scrollY + rect.bottom - (innerHeight - 16)), behavior: 'auto' });
      }
    });
    replyControls.set(list, button);
  }
  if (button.nextElementSibling !== list) list.before(button);
  const expanded = !list.hasAttribute('data-margin-replies-collapsed');
  const label = expanded ? '收起回复' : '展开回复';
  if (button.textContent !== label) button.textContent = label;
  button.setAttribute('aria-expanded', String(expanded));
  // 原生尚未展开时不显示扩展按钮；我们自己折叠后仍保留重开入口。
  const visible = !expanded || getComputedStyle(list).display !== 'none';
  button.style.display = visible ? 'block' : 'none';
  button.hidden = !visible;
}

function retreeAll(): void {
  for (const sr of treeRoots) { if (sr.host.isConnected) layout(sr); else treeRoots.delete(sr); }
  for (const l of treeLists) { if (l.isConnected) layoutOld(l); else treeLists.delete(l); }
}

/**
 * 回车直接发评论（v0.47.4，用户要求）：B 站原生评论框里回车只换行，要点「发布」。
 * 改成：回车发送，Shift+回车换行；输入法选字中（isComposing / keyCode 229）、正在打 @ 某人时不发送，交给原生处理。
 * 评论框在多层 shadow root 里，用 composedPath 找到所在的 bili-comment-box，再点它自己的发布按钮。
 */
function enterToSend(signal: AbortSignal): void {
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.keyCode === 229) return;
    const path = e.composedPath();
    const editable = path.find((n): n is HTMLElement => n instanceof HTMLElement && (n.isContentEditable || n.tagName === 'TEXTAREA'));
    if (!editable) return;
    const box = path.find((n): n is HTMLElement => n instanceof HTMLElement && n.tagName === 'BILI-COMMENT-BOX');
    if (!box?.shadowRoot) return;
    const text = (editable as HTMLTextAreaElement).value ?? editable.innerText ?? '';
    if (!text.trim()) return;
    // 正在输入 @用户名：回车留给原生的候选列表
    const sel = (editable.getRootNode() as ShadowRoot & { getSelection?: () => Selection | null }).getSelection?.() ?? getSelection();
    const before = sel && sel.anchorNode ? (sel.anchorNode.textContent ?? '').slice(0, sel.anchorOffset) : '';
    if (/@[^\s@]{0,20}$/.test(before)) return;
    const btn = box.shadowRoot.querySelector<HTMLElement>('#pub button') ?? box.shadowRoot.querySelector<HTMLElement>('#pub');
    if (!btn || btn.hasAttribute('disabled')) return;
    e.preventDefault();
    e.stopPropagation();
    btn.click();
  }, { capture: true, signal });
}
