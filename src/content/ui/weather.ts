/**
 * Home weather card: the left side is a dot-matrix sky that evolves with local time (sun arcing, moon phases and stars, cloud / rain / snow / fog / wind animations), the right side shows the city + local clock + the next 6 time slots and a 3-day forecast.
 * Click the city name to change it; animations run only while the card is visible, the page is not scrolling, and "reduce motion" is off; weather data refreshes every 30 minutes.
 */
import { every } from '../sched';
import { introActive } from '../intro-gate';
import { appendMarkup, h } from '../dom';
import { weather, localWeather, setLoc, savedLoc } from '../api/weather';
import type { Wx } from '../api/weather-model';
import { createCityPicker } from './city-picker';
import { WEATHER_SKIES, WEATHER_SKY_LAYERS, moonAge, weatherScene, glyphSvg, SKY_PITCH, FRAME } from './dotsky';
import { onMotionChange, reducedMotion } from '../motion';
import { PrivacyBlocked } from '../../shared/privacy';
import { onSettingsChange, saveSettings } from '../../shared/settings';

/**
 * 首页天气卡：21st「Weather Widget」（vijayksingh）的横版排法——
 * 左边下沉的点阵天空（太阳按当地钟点走弧线、夜里月相 + 星星、云雨雪雾风都会动），地面上放像素体温度和天气；
 * 右边城市 + 更新时间 + 当地时钟，未来 6 个时段（每 3 小时），再下面 3 天的低温→高温点条。
 * 点城市名可以改城市。动画只在卡片可见、页面没在滚动、没开「减少动态效果」时跑。
 */

const GRID = { cols: 30, rows: 26, horizon: 19 };
const deg = (n: number) => `${Math.round(n)}°`;

export function createWeather(onPrivacy?: () => void) {
  const el = h('section', { class: 'wx', 'aria-label': '天气' });
  el.append(h('div', { class: 'wx-sky sk' }), h('div', { class: 'wx-side' }));
  let wx: Wx | null = null, refreshFailed = false;
  let tick = 0, visible = false;
  let disposed = false;
  let stop: (() => void) | null = null;

  const localHour = () => {
    const d = new Date(Date.now() + (wx?.offset ?? 0) * 1000);
    return d.getUTCHours() + d.getUTCMinutes() / 60;
  };
  const clock = (at = Date.now()) => {
    const d = new Date(at + (wx?.offset ?? 0) * 1000);
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  };

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${GRID.cols * SKY_PITCH} ${GRID.rows * SKY_PITCH}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMax slice');
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  // 每层一个固定的 <path>，每帧只改变了的 d：以前整段 innerHTML 重写，6 次/秒重建节点 + 重新布局
  const layers = new Map<string, SVGPathElement>();
  for (const l of WEATHER_SKY_LAYERS) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('class', `s-${l}`);
    layers.set(l, path); svg.append(path);
  }
  const paint = () => {
    if (!wx) return;
    const p = weatherScene({ ...GRID, hour: localHour(), sky: { ...WEATHER_SKIES[wx.kind], moonPhase: moonAge(new Date()) }, tick }) as unknown as Record<string, string>;
    for (const [l, path] of layers) {
      const d = p[l] || '';
      if (path.getAttribute('d') !== d) { if (d) path.setAttribute('d', d); else path.removeAttribute('d'); }
    }
  };
  const clockEl = h('span', { class: 'wx-clock' });
  const updatedEl = h('span', {});
  const updateFreshness = () => {
    if (!wx) return;
    const published = wx.source === 'nmc' && wx.sourceAt;
    const at = published || wx.at;
    const local = new Date(at + wx.offset * 1000);
    const today = new Date(Date.now() + wx.offset * 1000);
    const sameDay = local.toISOString().slice(0, 10) === today.toISOString().slice(0, 10);
    const when = sameDay ? clock(at) : `${local.getUTCMonth() + 1}/${local.getUTCDate()}`;
    const label = when + (wx.stale || refreshFailed ? ' 待更新' : published ? ' 发布' : ' 更新');
    if (updatedEl.textContent !== label) updatedEl.textContent = label;
  };
  // 时钟单独一个 15 秒的周期任务（v0.47，评论区：右上角时间停在打开页面那一刻）：
  // 以前跟着天空动画走，滚动中、打开面板、系统开了「减少动画」时动画暂停，时钟也跟着不动了。
  // 「减少动画」时天空不逐帧动，但太阳 / 月亮位置仍按当地时间每 15 秒重画一次。
  let stopClock: (() => void) | null = null;
  let fetchedAt = 0;
  const minute = () => {
    clockEl.textContent = clock();
    updateFreshness();
    if (reducedMotion()) paint();
    if (Date.now() - fetchedAt > 30 * 60_000) { fetchedAt = Date.now(); load(true); } // 天气数据半小时刷新一次
  };
  const run = () => {
    stop?.(); stop = null;
    stopClock?.(); stopClock = null;
    const app = el.closest('.app');
    if (disposed || !wx || !visible || document.hidden) return;
    minute();
    stopClock = every(15_000, minute);
    if (reducedMotion()) return;
    stop = every(FRAME, () => {
      if (app?.classList.contains('scrolling') || app?.classList.contains('sheeted') || introActive()) return;
      tick++; paint();
    });
  };
  const observer = new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); });
  observer.observe(el);
  document.addEventListener('visibilitychange', run);
  const stopMotion = onMotionChange(run);
  const onLocation = () => load();
  addEventListener('margin:wx-loc', onLocation);

  let closeCity: (() => void) | null = null;
  const editCity = (place: HTMLElement) => {
    closeCity?.();
    const picker = createCityPicker(async loc => { await setLoc(loc); closeCity?.(); });
    picker.el.classList.add('wx-city-picker');
    picker.input.value = savedLoc()?.name ?? wx?.loc.name ?? '';
    closeCity = () => { closeCity = null; picker.cancel(); picker.el.remove(); };
    picker.el.addEventListener('keydown', event => {
      if (event.key === 'Escape') { closeCity?.(); place.focus(); }
    });
    picker.el.addEventListener('focusout', event => {
      if (!(event.relatedTarget instanceof Node) || !picker.el.contains(event.relatedTarget)) closeCity?.();
    });
    el.append(picker.el);
    picker.input.focus(); picker.input.select();
  };

  const render = () => {
    if (!wx) return;
    closeCity?.();
    const w = wx;
    const sky = h('div', { class: 'wx-sky', role: 'img', 'aria-label': `${w.loc.name}：${w.condition}，${deg(w.temp)}` },
      svg,
      h('div', { class: 'wx-now' },
        h('span', { class: 'wx-temp' }, deg(w.temp)),
        h('span', { class: 'wx-cond' }, w.condition)));
    const place = h('button', { class: 'wx-city', type: 'button', title: [w.loc.region, w.loc.manual ? '手动选择' : 'IP 粗定位', '点击更换城市'].filter(Boolean).join(' · ') }, w.loc.name);
    place.onclick = () => editCity(place);
    clockEl.textContent = clock();
    updateFreshness();
    const hours = h('ol', { class: 'wx-hours', 'aria-label': w.stale ? '缓存中的时段预报' : '未来几个时段' },
      ...w.hours.map((x) => {
        const label = w.stale && x.label === '现在' ? '采集时' : x.label;
        const li = h('li', { 'aria-label': `${label} ${deg(x.temp)}` }, h('span', { class: 'wx-hl' }, label));
        appendMarkup(li, glyphSvg(x.kind, x.hour));
        li.append(h('b', {}, deg(x.temp)));
        return li;
      }));
    // 3 天：低温→高温点条，共用一个刻度（原 Weather.Week）
    const days = w.days.slice(0, 3).map((day, index) => {
      if (!w.stale) return day;
      const date = new Date(day.date ? day.date + 'T00:00:00Z' : w.at + w.offset * 1000 + index * 86400000);
      return { ...day, name: `${date.getUTCMonth() + 1}/${date.getUTCDate()}` };
    });
    const lo = Math.floor(Math.min(...days.map((d) => d.low), w.temp));
    const hi = Math.ceil(Math.max(...days.map((d) => d.high), w.temp));
    const span = Math.max(1, Math.min(20, hi - lo));
    const bar = (low: number, high: number, now?: number) => {
      let off = '', lit = '', cur = '';
      for (let i = 0; i <= span; i++) {
        const t = lo + i;
        const d = `M${i * 8 + 1} 0h6v6h-6Z`;
        if (now !== undefined && t === Math.round(now)) cur += d;
        else if (t >= Math.round(low) && t <= Math.round(high)) lit += d;
        else off += d;
      }
      return `<svg class="wx-bar" viewBox="0 0 ${(span + 1) * 8} 6" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true"><path class="b-off" d="${off}"/><path class="b-lit" d="${lit}"/><path class="b-now" d="${cur}"/></svg>`;
    };
    const week = h('ul', { class: 'wx-week', 'aria-label': w.stale ? '缓存中的日期预报' : '未来三天' },
      ...days.map((d, i) => {
        const li = h('li', { 'aria-label': `${d.name} ${deg(d.low)} 到 ${deg(d.high)}`, 'data-kind': d.kind }, h('span', { class: 'wx-dn' }, d.name));
        appendMarkup(li, glyphSvg(d.kind));
        li.append(h('span', { class: 'wx-lo' }, deg(d.low)));
        appendMarkup(li, bar(d.low, d.high, i === 0 ? w.temp : undefined));
        li.append(h('span', { class: 'wx-hi' }, deg(d.high)));
        return li;
      }));
    updatedEl.title = (w.cached ? '本地缓存 · ' : '') + '数据采集时间：' + new Date(w.at).toLocaleString();
    const side = h('div', { class: 'wx-side' },
      h('header', { class: 'wx-head' },
        h('div', { class: 'wx-place' }, place, h('small', {}, [w.feels === null ? '' : `体感 ${deg(w.feels)}`, w.rainPct === null ? '' : `降水 ${w.rainPct}%`, w.wind === null ? '' : `${Math.round(w.wind)} km/h`].filter(Boolean).join(' · '))),
        h('div', { class: 'wx-live' }, w.stale || refreshFailed ? null : h('i', { class: 'wx-led' }),
          w.source === 'nmc' ? h('a', { class: 'wx-source', href: 'https://www.nmc.cn/', target: '_blank', rel: 'noopener', title: `中央气象台实况发布于 ${new Date(w.sourceAt!).toLocaleString()}` }, '中央气象台') : null,
          updatedEl, clockEl)),
      w.hours.length ? hours : null, week);
    el.replaceChildren(sky, side);
    paint();
    run();
  };

  let loadSequence = 0;
  const load = (quiet = false) => {
    if (disposed) return;
    const request = ++loadSequence;
    let finished = false;
    void localWeather().then(cached => {
      if (!finished && request === loadSequence && cached && (!wx || wx.at < cached.at || wx.loc.lat !== cached.loc.lat || wx.loc.lon !== cached.loc.lon)) { wx = cached; render(); }
    }).catch(() => {});
    if (!quiet) fetchedAt = Date.now();
    weather().then((x) => { finished = true; if (request === loadSequence) { wx = x; refreshFailed = false; render(); } }).catch((err) => {
      finished = true;
      if (request !== loadSequence) return;
      if (err?.name === 'AbortError' && err?.message === '天气位置已更改') return;
      const choose = h('button', { type: 'button', class: 'ghost small', onclick: () => editCity(choose) }, '选择城市');
      if (err instanceof PrivacyBlocked) {
        wx = null; run(); closeCity?.();
        el.replaceChildren(h('div', { class: 'wx-empty' }, h('p', {}, '天气联网已关闭'),
          h('p', {}, '天气查询需要允许外部辅助服务，国内城市可离线选择'),
          choose,
          h('button', { type: 'button', class: 'ghost small', onclick: () => void saveSettings({ weather: false }) }, '隐藏天气卡片'),
          onPrivacy ? h('button', { type: 'button', class: 'ghost small', onclick: onPrivacy }, '天气联网设置') : null));
        return;
      }
      console.warn('[margin] weather', err);
      if (wx && wx.loc.lat === savedLoc()?.lat && wx.loc.lon === savedLoc()?.lon) {
        wx = { ...wx, cached: true, stale: true }; refreshFailed = true; render(); return;
      }
      wx = null; run();
      closeCity?.();
      const retry = h('button', { type: 'button', class: 'ghost small', onclick: () => { retry.disabled = true; retry.textContent = '重试中…'; load(); } }, '重试');
      const message = err?.name === 'AbortError' ? '天气请求超时，请重试'
        : err instanceof TypeError ? '天气请求失败，请检查网络或选择城市' : err instanceof Error ? err.message : '天气暂时取不到';
      el.replaceChildren(h('div', { class: 'wx-empty', role: 'status' },
        h('p', {}, message),
        h('div', { class: 'wx-recovery' }, choose, retry)));
    });
  };
  const stopSettings = onSettingsChange((next, previous) => {
    if (next.weather && next.privacyExternal !== previous.privacyExternal) load();
  });
  load();
  return { el, dispose() {
    disposed = true;
    loadSequence++;
    stopSettings();
    stopMotion();
    observer.disconnect();
    document.removeEventListener('visibilitychange', run);
    removeEventListener('margin:wx-loc', onLocation);
    stop?.();
    stopClock?.();
    closeCity?.();
    el.remove();
  } };
}
