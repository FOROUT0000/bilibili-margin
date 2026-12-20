import type { LiveUp } from '../api/dyn';
import { h } from '../dom';
import type { FilterRuntime } from '../filter-runtime';

/** Only one muted player per feed. Keep the link clickable even when the player is loading. */
export function mountHomeLive(grid: HTMLElement, status: HTMLElement, rooms: LiveUp[], filter: FilterRuntime,
  enabled: () => boolean, signal: AbortSignal) {
  let timer = 0;
  let frame: HTMLIFrameElement | undefined;
  const stop = () => {
    clearTimeout(timer);
    frame?.remove();
    frame = undefined;
  };
  signal.addEventListener('abort', stop, { once: true });
  document.addEventListener('visibilitychange', stop, { signal });
  window.addEventListener('pagehide', stop, { signal });

  function card(room: LiveUp): HTMLElement {
    const link = { href: room.url, target: '_blank' };
    const title = room.title || (room.name ? room.name + ' 的直播间' : '直播间');
    const cover = h('a', { ...link, class: 'cover', 'aria-label': title },
      (room.cover || room.face) && h('img', { src: room.cover || room.face, alt: '', loading: 'lazy', decoding: 'async' }),
      h('span', { class: 'dur' }, '直播中'));
    cover.addEventListener('pointerenter', e => {
      if (e.pointerType === 'touch' || !enabled()) return;
      stop();
      timer = window.setTimeout(() => {
        if (!enabled() || signal.aborted || !cover.isConnected || !cover.matches(':hover')) return;
        // followingLive constructs the room URL from a validated positive ID.
        const cid = room.url.split('/').pop();
        frame = h('iframe', {
          src: `https://www.bilibili.com/blackboard/live/live-activity-player.html?cid=${cid}&mute=1&danmaku=0&recommend=0&autoplay=1`,
          allow: 'autoplay', tabindex: '-1', 'aria-hidden': 'true', title: '静音直播预览',
        });
        cover.append(frame);
      }, 500);
    });
    cover.addEventListener('pointerleave', stop);
    cover.addEventListener('click', stop);
    return h('article', { class: 'card home-live' },
      h('div', { class: 'card-cover-wrap' }, cover),
      h('div', { class: 'body' }, h('a', { ...link, class: 'title', title }, title),
        h('div', { class: 'meta' }, h('span', { class: 'author' }, h('span', { class: 'author-name' }, room.name)))));
  }

  function paint() {
    stop();
    const visible = rooms.filter(r => filter.allows({ mid: r.mid, author: r.name, title: r.title }));
    grid.replaceChildren(...visible.map(card));
    grid.style.minHeight = '';
    status.textContent = visible.length ? '' : rooms.length ? '直播间已被当前规则过滤' : '关注的 UP 主暂时没有开播';
  }
  paint();
  return { paint, stop };
}
