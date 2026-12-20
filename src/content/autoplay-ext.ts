// 映间 MARGIN · 连播方式扩展（v0.61）
// 跑在页面主环境：官方「播放方式」为自动切集时才接管，播完暂停则开关置灰、不介入。
// 接管期间把播放器内存临时设为「播完暂停」，持久配置始终是用户自己的值。

type SceneKind = 'bangumi' | 'multiPage' | 'collection' | 'single';
type PrefKey = 'bangumi' | 'multiPage' | 'collection' | 'recommend';

interface SceneInfo {
  pref: PrefKey;
  /** true=应该连播 false=到末集该停 null=进度未知，不介入 */
  ok: boolean | null;
}

interface Progress {
  current: number;
  total: number;
}

interface Prefs {
  collection: boolean;
  multiPage: boolean;
  bangumi: boolean;
  recommend: boolean;
}

(() => {
  'use strict';
  if (new URLSearchParams(location.search).get('margin') === 'off' || sessionStorage.getItem('margin:off')) return;

  const PROFILE_KEY = 'bpx_player_profile';
  const AUTO = 0;
  const PAUSE = 2;

  const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

  async function waitFor<T>(fn: () => T | null | undefined | false, opts?: { timeout?: number; interval?: number }): Promise<T | null> {
    const timeout = opts?.timeout ?? 30000;
    const interval = opts?.interval ?? 250;
    const t0 = Date.now();
    while (extEnabled && Date.now() - t0 < timeout) {
      try {
        const v = fn();
        if (v) return v;
      } catch { /* 继续等 */ }
      await sleep(interval);
    }
    return null;
  }

  interface PlayerLike {
    on?(name: string, fn: () => void): void;
    off?(name: string, fn: () => void): void;
    setHandoff?(value: number): void;
    getHandoff?(): number;
    mediaElement?(): HTMLMediaElement | null;
  }

  const getPlayer = (): PlayerLike | null =>
    (window as { player?: PlayerLike }).player ?? null;

  const hasPlayer = (): boolean => getPlayer() !== null;

  const collectionSelector = '.video-pod__list.section, .base-video-sections, .base-video-sections-v1';
  const partSelector = '.multip, .multi-page, .multi-page-v1, .video-pod__list';
  const Scene = {
    settle(): SceneKind {
      if (/\/bangumi\/play\/ep\d+/.test(location.pathname)) return 'bangumi';
      // 合集容器里也会有分 P 列表。按所属合集判定，避免读到子列表的 1/1。
      if (document.querySelector(collectionSelector)) return 'collection';
      if (document.querySelector(partSelector)) return 'multiPage';
      return 'single';
    },

    collectionProgress(kind: 'collection' | 'multiPage'): Progress | null {
      const root = document.querySelector(kind === 'collection' ? collectionSelector : partSelector);
      if (!root) return null;
      const scope = root.closest('.base-video-sections, .base-video-sections-v1, .video-pod') ?? root;
      const counters = scope.querySelectorAll('.video-pod__header .amt, .list-count');
      let result: Progress | null = null;
      for (const el of counters) {
        if (kind === 'collection' && el.closest('.multi-page, .multi-page-v1, .multip')) continue;
        const m = el.textContent?.match(/(\d+)\s*[/／]\s*(\d+)/);
        if (!m) continue;
        const current = Number(m[1]), total = Number(m[2]);
        if (!current || current > total) return null;
        if (result && (result.current !== current || result.total !== total)) return null;
        result = { current, total };
      }
      return result;
    },

    bangumiProgress(): Progress | null {
      const links = document.querySelectorAll<HTMLAnchorElement>('a[href*="/bangumi/play/ep"]');
      if (!links.length) return null;
      const cur = (location.pathname.match(/ep(\d+)/) || [])[1];
      if (!cur) return null;

      // 番剧导航里 listItem 是 PV，numberItem 才是正片
      let total = 0;
      let current = 0;
      for (const a of links) {
        const holder = a.closest('[class*="EpisodeVirtualList_numberItem"], [class*="EpisodeVirtualList_listItem"]');
        if (!holder || /listItem/.test(String(holder.className))) continue;
        total++;
        if (current === 0) {
          const m = (a.getAttribute('href') ?? '').match(/ep(\d+)/);
          if (m && m[1] === cur) current = total;
        }
      }
      if (!total) return null;
      return { current, total };
    },
  };

  const EXT_KEY = 'margin:autoplay-ext';
  const EXT_EVENT = 'margin:autoplay-ext';
  const EXT_ATTR = 'data-margin-autoplay-ext';

  const readExtEnabled = (): boolean => {
    try {
      return localStorage.getItem(EXT_KEY) === '1';
    } catch {
      return false;
    }
  };
  let extEnabled = readExtEnabled();

  /** 读官方「播放方式」：0=自动切集 2=播完暂停。 */
  function readOfficialMode(): number | null {
    try {
      const raw = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? '{}') as {
        media?: { handoff?: unknown };
      };
      return typeof raw.media?.handoff === 'number' ? raw.media.handoff : null;
    } catch {
      return null;
    }
  }

  const STORE_KEY = 'margin-patch:autoplay';
  const DEFAULTS: Prefs = {
    collection: true,
    multiPage: true,
    bangumi: true,
    recommend: false,
  };
  let prefs: Prefs = { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as Partial<Prefs> | null;
    if (saved && typeof saved === 'object') prefs = { ...DEFAULTS, ...saved };
  } catch { /* 忽略损坏存储 */ }
  const savePrefs = (): void => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(prefs));
    } catch { /* 隐私模式 */ }
  };

  const AutoPlay = {
    current(): SceneInfo {
      const kind = Scene.settle();

      if (kind === 'bangumi') {
        const p = Scene.bangumiProgress();
        if (!p || p.current <= 0) return { pref: 'bangumi', ok: null };
        return { pref: 'bangumi', ok: p.current < p.total };
      }
      if (kind === 'single') return { pref: 'recommend', ok: true };

      const p = Scene.collectionProgress(kind);
      if (!p) return { pref: kind, ok: null };
      return { pref: kind, ok: p.current < p.total };
    },

    /** 当前是否应该连播；null 表示不确定 */
    want(): boolean | null {
      const s = this.current();
      if (s.ok === null) return null;
      return prefs[s.pref] && s.ok;
    },
  };

  /**
   * 是否拦下这次的播放结束跳转。
   * 只在「插件开着 + 官方是自动切集 + 明确不该连播」时才拦，
   * 其余情况一律放行，交给 B 站自己处理。
   */
  function shouldBlock(): boolean {
    if (!extEnabled) return false;
    if (readOfficialMode() !== AUTO) return false;
    return AutoPlay.want() === false;
  }

  const SWITCH_ITEMS: ReadonlyArray<{ key: PrefKey; label: string }> = [
    { key: 'collection', label: '合集连播' },
    { key: 'multiPage', label: '分P连播' },
    { key: 'bangumi', label: '番剧连播' },
    { key: 'recommend', label: '推荐连播' },
  ];

  /** 尺寸对齐 B 站原生 .bui-switch-body（30x20） */
  function makeSwitch({ key, label }: { key: PrefKey; label: string }): HTMLDivElement {
    const ROW_H = 32;
    const TRACK_W = 30;
    const TRACK_H = 20;
    const KNOB = 16;
    const TRAVEL = TRACK_W - KNOB - 4;

    const area = document.createElement('div');
    area.className = 'margin-patch-switch';
    area.dataset.pref = key;
    area.style.cssText = `display:flex;align-items:center;justify-content:space-between;
      width:100%;height:${ROW_H}px;padding:0 12px;box-sizing:border-box;cursor:pointer;
      transition:opacity .15s ease;`;

    const lab = document.createElement('span');
    lab.className = 'margin-patch-label';
    lab.textContent = label;
    lab.style.cssText = 'font-size:12px;color:#fff;line-height:1;flex:0 0 auto;';

    const track = document.createElement('span');
    track.className = 'margin-patch-track';
    track.style.cssText = `position:relative;display:inline-block;
      width:${TRACK_W}px;height:${TRACK_H}px;border-radius:${TRACK_H / 2}px;
      flex:0 0 auto;transition:background .18s ease;box-sizing:border-box;`;

    const knob = document.createElement('span');
    knob.className = 'margin-patch-knob';
    knob.style.cssText = `position:absolute;top:2px;left:2px;
      width:${KNOB}px;height:${KNOB}px;border-radius:50%;background:#fff;
      transition:transform .18s ease;box-sizing:border-box;`;
    track.append(knob);

    const paint = (on: boolean): void => {
      track.style.background = on ? '#00a1d6' : '#7f7f7f';
      knob.style.transform = on ? `translateX(${TRAVEL}px)` : 'translateX(0)';
    };
    paint(prefs[key]);

    area.append(lab, track);

    area.addEventListener('click', (e) => {
      e.stopPropagation();
      if (area.dataset.disabled === '1') return;
      prefs[key] = !prefs[key];
      paint(prefs[key]);
      savePrefs();
    });

    return area;
  }

  /**
   * 官方「播放方式」是自动切集时才让四个开关可操作；
   * 播完暂停时置灰，因为这时候接管没有意义。
   */
  function syncSwitchUsability(): void {
    const usable = extEnabled && readOfficialMode() === 0;
    for (const el of document.querySelectorAll<HTMLElement>('.margin-patch-switch')) {
      el.dataset.disabled = usable ? '0' : '1';
      el.style.opacity = usable ? '1' : '0.42';
      el.style.pointerEvents = usable ? 'auto' : 'none';
    }
    const hint = document.querySelector<HTMLElement>('.margin-patch-hint');
    if (hint) hint.style.display = usable ? 'none' : '';
  }

  function mountSettingSwitches(): boolean {
    const right = document.querySelector('.bpx-player-ctrl-setting-menu-right');
    if (!right) return false;

    const existing = right.querySelector('.margin-patch-group');
    if (!extEnabled) {
      existing?.remove();
      return true;
    }
    if (existing) {
      syncSwitchUsability();
      return true;
    }

    const group = document.createElement('div');
    group.className = 'margin-patch-group';
    group.style.cssText = 'padding:8px 0 4px;';

    const title = document.createElement('div');
    title.textContent = '连播';
    title.style.cssText = 'padding:2px 0 6px;font-size:13px;opacity:.72;';
    group.append(title);

    const hint = document.createElement('div');
    hint.className = 'margin-patch-hint';
    hint.textContent = '需将「播放方式」设为自动切集';
    hint.style.cssText = 'padding:0 12px 6px;font-size:11px;opacity:.5;line-height:1.4;';
    group.append(hint);

    for (const item of SWITCH_ITEMS) group.append(makeSwitch(item));

    right.append(group);
    syncSwitchUsability();
    return true;
  }

  const disposers: Array<() => void> = [];

  function startFunctionalWatch(): void {
    if (disposers.length || !extEnabled) return;
    mountSettingSwitches();

    // 视频元素的 ended 早于播放器自己的 Player_Ended：这段窗口里把内存设成
    // 「播完暂停」，B 站会走完整暂停路径——结束页照常渲染、不跳下一集。
    // setHandoff 会同步保存播放器配置，且原生结束逻辑也可能再保存一次。
    // 接管结束前只过滤本页写入的临时值，让其他标签始终读到用户的选择。
    let takeover: (() => void) | null = null;
    let settleTimer = 0;
    let finishedVideo: HTMLVideoElement | null = null;
    const mainVideo = (target: EventTarget | null, p: PlayerLike | null): target is HTMLVideoElement => {
      if (!(target instanceof HTMLVideoElement)) return false;
      const container = target.closest('.bpx-player-container');
      if (!container || !p) return false;
      try {
        const media = p.mediaElement?.();
        if (media) return target === media;
      } catch { return false; }
      // Older players expose no media accessor. Infer the owner only if it is unambiguous.
      return document.querySelectorAll('.bpx-player-container').length === 1 && target === container.querySelector('video');
    };

    const onEnded = (e: Event): void => {
      const t = e.target;
      const p = getPlayer();
      if (!mainVideo(t, p) || takeover || finishedVideo === t || !shouldBlock()) return;
      if (!p?.getHandoff || !p.setHandoff) return;

      const storage = Storage.prototype;
      const setItem = storage.setItem;
      let settingMode: number | undefined;
      let temporaryProfile: string | null = null;
      const save: Storage['setItem'] = function (this: Storage, key, value) {
        if (this === localStorage && key === PROFILE_KEY && (settingMode !== undefined || (takeover === release && getPlayer() === p))) {
          if (value === temporaryProfile) return;
          try {
            const profile = JSON.parse(value) as { media?: { handoff?: unknown } };
            if (profile?.media?.handoff === (settingMode ?? PAUSE)) {
              const mode = readOfficialMode();
              if (mode === null) return;
              if (profile.media.handoff !== mode) {
                if (settingMode !== undefined) temporaryProfile = value;
                profile.media.handoff = mode;
                value = JSON.stringify(profile);
                if (value === localStorage.getItem(key)) return;
              }
            }
          } catch { /* 保留播放器原始写入 */ }
        }
        setItem.call(this, key, value);
      };
      const setTemporaryMode = (mode: number): void => {
        settingMode = mode;
        try { p.setHandoff?.(mode); } finally { settingMode = undefined; }
      };
      const release = (): void => {
        if (takeover !== release) return;
        takeover = null;
        clearTimeout(settleTimer);
        try {
          if (getPlayer() !== p || p.getHandoff?.() !== PAUSE) return;
          const mode = readOfficialMode();
          if (mode !== PAUSE) setTemporaryMode(mode ?? AUTO);
        } catch { /* 播放器可能已经销毁 */ }
        finally {
          if (storage.setItem === save) storage.setItem = setItem;
        }
      };
      try {
        if (p.getHandoff() !== AUTO) return;
        storage.setItem = save;
      } catch {
        return;
      }
      takeover = release;
      try {
        setTemporaryMode(PAUSE);
      } catch {
        release();
        return;
      }
      finishedVideo = t;

      const settle = (left: number): void => {
        if (takeover !== release) return;
        const wrap = document.querySelector('.bpx-player-ending-wrap');
        const len = wrap ? (wrap.textContent ?? '').replace(/\s+/g, '').length : 0;
        if (len > 0 || left <= 0) {
          release();
          return;
        }
        settleTimer = window.setTimeout(() => settle(left - 1), 16);
      };
      settleTimer = window.setTimeout(() => settle(186), 0);   // 3 秒兜底
    };
    document.addEventListener('ended', onEnded, true);

    // 只关心主视频换源、换集或重播，忽略预览视频的事件。
    const onMediaStart = (e: Event): void => {
      if (!mainVideo(e.target, getPlayer())) return;
      takeover?.();
      finishedVideo = null;
    };
    document.addEventListener('loadedmetadata', onMediaStart, true);
    document.addEventListener('playing', onMediaStart, true);

    // 离开页面（点推荐视频、刷新、关标签）时兜底收尾
    const onHide = (): void => { takeover?.(); };
    window.addEventListener('pagehide', onHide);

    const onStorage = (e: StorageEvent): void => {
      if (e.storageArea !== localStorage || (e.key !== PROFILE_KEY && e.key !== null)) return;
      if (readOfficialMode() !== AUTO) takeover?.();
      syncSwitchUsability();
    };
    window.addEventListener('storage', onStorage);

    // 齿轮悬停、点击或键盘聚焦时才等待面板挂载，避开弹幕和列表的高频 DOM 变化。
    let menuTimer = 0;
    const onSettings = (event: Event): void => {
      const target = event.target;
      if (!(target instanceof Element) || !target.closest('.bpx-player-ctrl-setting')) return;
      if (mountSettingSwitches() || menuTimer) return;
      let attempts = 0;
      const retry = (): void => {
        menuTimer = 0;
        if (!mountSettingSwitches() && ++attempts < 30) menuTimer = window.setTimeout(retry, 100);
      };
      menuTimer = window.setTimeout(retry, 100);
    };
    for (const type of ['pointerover', 'focusin', 'click']) document.addEventListener(type, onSettings, true);

    // 在原生控件应用选择前释放，用户主动选「播完暂停」也能正常触发保存。
    const onModeInput = (e: Event): void => {
      if (!e.isTrusted) return;
      const t = e.target;
      if (!(t instanceof Element)) return;
      if (!t.closest('.bpx-player-ctrl-setting-handoff')) return;
      if (e instanceof PointerEvent && e.button !== 0) return;
      if (e instanceof KeyboardEvent && (e.isComposing || ![' ', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key))) return;
      takeover?.();
      window.setTimeout(() => syncSwitchUsability(), 150);
    };
    const modeEvents = ['pointerdown', 'keydown', 'click'];
    for (const type of modeEvents) window.addEventListener(type, onModeInput, true);

    disposers.push(() => {
      document.removeEventListener('ended', onEnded, true);
      document.removeEventListener('loadedmetadata', onMediaStart, true);
      document.removeEventListener('playing', onMediaStart, true);
      for (const type of ['pointerover', 'focusin', 'click']) document.removeEventListener(type, onSettings, true);
      clearTimeout(menuTimer);
      for (const type of modeEvents) window.removeEventListener(type, onModeInput, true);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('storage', onStorage);
      takeover?.();
    });
  }

  function stopFunctionalWatch(): void {
    for (const fn of disposers) {
      try {
        fn();
      } catch { /* 忽略 */ }
    }
    disposers.length = 0;
  }

  /** 总开关切换：启用则挂开关起监听，停用则拆干净 */
  function onExtChanged(): void {
    if (extEnabled) {
      mountSettingSwitches();
      // 启用时才等播放器，避免停用状态下白等
      void (async () => {
        if (await waitFor(hasPlayer, { timeout: 30000, interval: 200 })) {
          startFunctionalWatch();
        }
      })();
    } else {
      stopFunctionalWatch();
      mountSettingSwitches();
    }
  }

  /** 配置监听常驻，很轻；否则关掉后就收不到重新开启 */
  function listenExtChanges(): void {
    const sync = (incoming?: string): void => {
      const next = incoming === '0' ? false
                 : incoming === '1' ? true
                 : readExtEnabled();
      if (next === extEnabled) return;
      extEnabled = next;
      onExtChanged();
    };

    document.addEventListener(EXT_EVENT, (e) => {
      const detail = (e as CustomEvent<string>).detail;
      sync(typeof detail === 'string' ? detail : undefined);
    }, true);

    new MutationObserver(() => sync()).observe(document.documentElement, {
      attributes: true,
      attributeFilter: [EXT_ATTR],
    });

    window.addEventListener('storage', (e) => {
      if (e.key === EXT_KEY) sync();
    });
  }

  async function main(): Promise<void> {
    listenExtChanges();

    // 停用状态下只保留配置监听，不等播放器
    extEnabled = readExtEnabled();
    if (!extEnabled) return;

    if (!await waitFor(hasPlayer)) return;

    // 给内容脚本一拍时间写进当前设置
    await sleep(300);
    extEnabled = readExtEnabled();
    if (!extEnabled) return;

    mountSettingSwitches();
    startFunctionalWatch();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => void main(), { once: true });
  } else {
    void main();
  }
})();
