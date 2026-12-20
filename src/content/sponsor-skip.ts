/**
 * MARGIN · Ad chapter skipping: reads Bilibili's official view_points chapter data (cached 10 minutes by bvid+cid),
 * jumps ad segments via the native timeupdate event, and shows a 10-second undo notice; enabled/disabled via settings from main.ts and modal-frame.ts.
 */
import { findPrimaryVideo } from './modal-media';
import { every } from './sched';
import { decimalId } from '../shared/json';
import { getJSON, getWbi } from './api/http';
import { isFestival, playerVideoId } from './routes';
import { parseSponsorChapters, sponsorRanges, type SponsorSegment } from '../shared/sponsor';

interface VideoPart { page: number; cid: number | string; duration?: number }
interface ChapterData { cid?: string | number; view_points?: unknown }
const chapters = new Map<string, { at: number; segments: SponsorSegment[] }>();

async function loadChapters(bvid: string, page: number, signal: AbortSignal): Promise<SponsorSegment[]> {
  const meta = await getJSON<{ pages?: VideoPart[]; cid?: string | number; duration?: number }>('/x/web-interface/view', { bvid }, signal);
  const part = meta?.pages?.find(p => p.page === page)
    ?? (page === 1 && !meta?.pages?.length && meta?.cid ? meta : undefined);
  const cid = decimalId(part?.cid);
  if (!part || !cid || cid === '0') throw new Error('缺少当前分 P 的信息');
  const key = bvid + ':' + cid;
  const hit = chapters.get(key);
  if (hit && Date.now() - hit.at < 600_000) return hit.segments;
  // A valid player response without chapters is common. Only retry failed requests.
  const player = await getWbi<ChapterData>('/x/player/wbi/v2', { bvid, cid }, signal).catch(() => {
    signal.throwIfAborted();
    return getJSON<ChapterData>('/x/player/v2', { bvid, cid }, signal);
  });
  if (!player || (player.cid != null && decimalId(player.cid) !== cid)) throw new Error('章节与当前分 P 不符');
  const segments = parseSponsorChapters(player.view_points, cid, Number(part.duration) || 0);
  if (chapters.size >= 32) chapters.delete(chapters.keys().next().value!);
  chapters.set(key, { at: Date.now(), segments });
  return segments;
}

let stop: (() => void) | null = null;

/** 使用原生 video 的 timeupdate 事件，无逐帧扫描、额外播放器或统计上报。 */
export function setSponsorSkip(enabled: boolean): void {
  if (!enabled) { stop?.(); stop = null; return; }
  if (stop || (!playerVideoId() && !isFestival())) return;
  let key = '', gen = 0, cid = '';
  let video: HTMLVideoElement | null = null;
  let segments: SponsorSegment[] = [];
  const ignored = new Set<string>();
  let notice: HTMLElement | null = null, timer = 0;
  let request: AbortController | null = null;
  const clearNotice = () => { clearTimeout(timer); notice?.remove(); notice = null; };
  const tick = () => {
    const v = video;
    if (!v || v.paused || v.ended || v.seeking || !Number.isFinite(v.duration) || v.duration <= 0 || playerVideoId()?.key !== key) return;
    const range = sponsorRanges(segments, cid, v.duration).find((s) => v.currentTime >= s.start && v.currentTime < s.end && !ignored.has(`${s.start}:${s.end}`));
    if (!range) return;
    const resume = v.currentTime, source = v, generation = gen;
    v.currentTime = range.end;
    document.getElementById('margin-danmaku-jump')?.remove();
    document.getElementById('margin-danmaku-airborne')?.remove();
    showNotice(v, '已跳过广告章节', '撤销跳过', () => {
      if (video === source && gen === generation && playerVideoId()?.key === key) {
        ignored.add(`${range.start}:${range.end}`);
        source.currentTime = resume;
      }
    });
  };
  const showNotice = (v: HTMLVideoElement, message: string, label: string, action: () => void) => {
    clearNotice();
    const host = document.createElement('div'); host.id = 'margin-sponsor-notice';
    host.style.cssText = 'position:absolute;left:20px;bottom:64px;z-index:100;pointer-events:auto';
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = ':host{font:13px/1.5 system-ui;color:#fff}div{display:flex;gap:12px;align-items:center;padding:10px 14px;border-radius:10px;background:#202124;box-shadow:0 2px 12px #0004}button{font:inherit;border:0;border-radius:6px;padding:4px 8px;background:#fff;color:#202124;cursor:pointer}button:focus-visible{outline:2px solid #00aeec;outline-offset:2px}';
    const row = document.createElement('div'); row.setAttribute('role', 'status');
    const text = document.createElement('span'); text.textContent = message;
    const undo = document.createElement('button'); undo.type = 'button'; undo.textContent = label;
    undo.addEventListener('click', () => { clearNotice(); action(); });
    row.append(text, undo); root.append(style, row);
    // 放在播放器内部，网页全屏 / 原生全屏仍能看到撤销入口。
    const owner = v.getRootNode();
    const player = (owner instanceof ShadowRoot ? owner.host : v).closest<HTMLElement>('.bpx-player-video-area, .bpx-player-container') ?? document.querySelector<HTMLElement>('.bpx-player-video-area, .bpx-player-container');
    if (player) { player.append(host); notice = host; timer = window.setTimeout(clearNotice, 10_000); }
  };
  const sync = () => {
    const current = playerVideoId();
    const next = current && document.querySelector('.bpx-player-video-wrap, #bilibili-player, .bpx-player-container, .bilibili-player')
      ? findPrimaryVideo(document) : null;
    if (next !== video) {
      clearNotice();
      video?.removeEventListener('timeupdate', tick); video?.removeEventListener('loadedmetadata', tick);
      video = next; video?.addEventListener('timeupdate', tick); video?.addEventListener('loadedmetadata', tick);
    }
    const nextKey = video ? current?.key ?? '' : '';
    if (nextKey === key) return;
    ignored.clear();
    key = nextKey;
    const g = ++gen;
    segments = []; cid = ''; clearNotice(); request?.abort();
    if (!current || !video) return;
    const own = request = new AbortController();
    const timeout = window.setTimeout(() => own.abort(), 12_000);
    // 当前分 P 的 CID 从 B 站元数据取得，禁止把另一 P 的广告套过来。
    loadChapters(current.bvid, current.part, own.signal).then(result => {
      if (g !== gen || playerVideoId()?.key !== key) return;
      segments = result; cid = result[0]?.cid ?? ''; tick();
    }).catch(() => {
      if (g !== gen || !video || playerVideoId()?.key !== key) return;
      showNotice(video, '广告章节暂时无法读取，视频将正常播放', '重试', () => {
        if (g === gen) { key = ''; sync(); }
      });
    }).finally(() => clearTimeout(timeout));
  };
  const cancel = every(1000, sync, { hidden: true });
  stop = () => {
    ++gen; request?.abort(); cancel(); clearNotice();
    video?.removeEventListener('timeupdate', tick); video?.removeEventListener('loadedmetadata', tick);
  };
  sync();
}
