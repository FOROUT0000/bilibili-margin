/**
 * Renders the home background using WebGL shaders, custom images, or the live-wallpaper stage.
 * Coordinates theme transitions, frame scheduling, the glass lens, and custom-image compression.
 */
import { introActive, onIntroEnd } from '../intro-gate';
import { isSoftwareGl } from './software-gl';
import { trackWallpaperPointer } from '../../shared/wallpaper-pointer';
import type { Background, ShaderId } from '../../shared/settings';
import { BG_IMAGE_KEY } from '../../shared/settings';
import {
  clampWallpaperBlur,
  clampWallpaperRate,
  isWallpaperAccent,
  type ParentToStageMessage,
  type StageConfig,
  type StageToParentMessage,
} from '../../shared/wallpaper';
import { PALETTES, SHADER_IDS } from './shaders';
import type { FluxField } from './flux';
import { setupQuad, ShaderProgram } from './program';
import { h } from '../dom';
import { GlassLens } from './lens';
import { GateFlow } from './gate';
import { onMotionChange, reducedMotion } from '../motion';

const LAST_KEY = 'margin:last-shader';

/** 首页背景层：WebGL 着色器（半分辨率、跟随屏幕刷新率，持续掉帧降到 30fps，隐藏时暂停）或自定义图片 */
export class BackgroundLayer {
  readonly el = h('div', { class: 'bg', 'aria-hidden': 'true' });
  private canvas = h('canvas', {});
  private img = h('div', { class: 'bg-img' });
  private wall: HTMLIFrameElement | null = null;
  private wallReady = false;
  private wallOrigin = '';
  private wallWake: AbortController | null = null;
  private wallScroll: AbortController | null = null;
  private trackWallPointer?: ReturnType<typeof trackWallpaperPointer>;
  private scrollPaused = false;
  private scrollTimer = 0;
  private lastWallPlayback = '';
  private gl: WebGLRenderingContext | null = null;
  private prog: ShaderProgram | null = null;
  private raf = 0;
  private last = 0;
  private start = performance.now();
  private current: ShaderId | null = null;
  private theme: 'light' | 'dark' = 'dark';
  private cfg!: Background;
  private lens: GlassLens | null = null;
  private lensEl: HTMLElement | null = null;
  private pending = 0;
  private frameGeneration = 0;
  private imageRead = 0;
  private imageReady = false;
  private lifetime = new AbortController();
  private cached = false;

  constructor() {
    const { signal } = this.lifetime;
    this.el.append(this.canvas, this.img, h('div', { class: 'bg-scrim' }));
    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.disposeShader();
      this.gl = this.lens = null;
      if (this.cfg?.mode === 'fixed' || this.cfg?.mode === 'random') this.el.dataset.mode = 'off';
    }, { signal });
    this.canvas.addEventListener('webglcontextrestored', () => {
      if (this.cfg?.mode === 'fixed' || this.cfg?.mode === 'random') {
        void this.apply(this.cfg, this.theme).catch(() => console.warn('[MARGIN] 背景暂时不可用'));
      }
    }, { signal });
    // #31：设置没变时 chrome.storage.onChanged 不会触发，换图后得靠这个事件立刻重读到新图
    addEventListener('margin:bg-image', () => this.reloadImage(), { signal });
    const storageChanged: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (changes, area) => {
      if (area === 'local' && changes[BG_IMAGE_KEY]) this.reloadImage();
    };
    chrome.storage.onChanged.addListener(storageChanged);
    addEventListener('margin:bg-intensity', (e) => {
      const value = (e as CustomEvent<number>).detail;
      if (!this.cfg || !Number.isFinite(value) || value < 0 || value > 1) return;
      // 滑杆拖动只预览强度，不触发存储写入和整份设置面板同步；松手后再保存。
      this.cfg = { ...this.cfg, intensity: value };
      this.el.style.setProperty('--bg-o', String(value));
      if (this.lensEl) this.redraw();
    }, { signal });
    addEventListener('margin:bg-blur', (e) => {
      const blur = clampWallpaperBlur((e as CustomEvent<number>).detail);
      if (!this.cfg) return;
      this.cfg = { ...this.cfg, blur };
      this.applyImageOptics(blur);
      this.sendWallConfig();
    }, { signal });
    window.addEventListener('message', this.onWallMessage, { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stop();
      else this.loop();
      this.sendWallPause();
    }, { signal });
    addEventListener('pagehide', (event) => {
      if (!event.persisted) this.dispose();
      else {
        this.cached = true;
        this.stop();
        this.unmountWall();
      }
    }, { signal });
    addEventListener('pageshow', (event) => {
      if (!event.persisted) return;
      this.cached = false;
      if (this.cfg?.mode === 'wallpaper') this.mountWall();
      else this.loop();
    }, { signal });
    const resize = new ResizeObserver(([e]) => { this.size = { w: e.contentRect.width, h: e.contentRect.height }; this.resize(); });
    resize.observe(this.el);
    const stopMotion = onMotionChange(() => {
      this.stop();
      this.syncLens();
      this.sendWallPause();
      if (this.cfg?.mode === 'random' || this.cfg?.mode === 'fixed') {
        if (reducedMotion()) { this.kFrom = this.kTo = this.theme === 'dark' ? 1 : 0; this.kT0 = 0; }
        this.draw(performance.now());
        this.loop();
      }
    });
    signal.addEventListener('abort', () => {
      chrome.storage.onChanged.removeListener(storageChanged);
      resize.disconnect();
      stopMotion?.();
    }, { once: true });
    document.addEventListener('margin:page-dispose', () => this.dispose(), { once: true, signal });
  }

  private dispose(): void {
    if (this.lifetime.signal.aborted) return;
    this.imageRead++;
    this.lifetime.abort();
    this.unmountWall();
    this.disposeShader();
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.gl = null;
    this.img.style.backgroundImage = '';
  }
  private fadeMs = 1740;
  private kFrom = 0; private kTo = 0; private kT0 = 0;
  private kNow(now: number): number {
    if (!this.kT0) return this.kTo;
    const x = Math.min(1, (now - this.kT0) / this.fadeMs);
    if (x >= 1) { this.kT0 = 0; return this.kTo; }
    const e = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    return this.kFrom + (this.kTo - this.kFrom) * e;
  }

  apply(cfg: Background, theme: 'light' | 'dark', fade = 1740): Promise<void> {
    if (this.lifetime.signal.aborted) return Promise.resolve();
    const imageRead = ++this.imageRead;
    return this.applyConfig(cfg, theme, imageRead, fade).catch(error => {
      if (imageRead !== this.imageRead) return;
      this.disposeShader();
      this.el.dataset.mode = 'off';
      throw error;
    });
  }

  private async applyConfig(cfg: Background, theme: 'light' | 'dark', imageRead: number, fade: number): Promise<void> {
    const first = !this.cfg;
    const prevMode = this.cfg?.mode;
    this.cfg = cfg;
    if (cfg.mode !== 'image') this.imageReady = false;
    const target = theme === 'dark' ? 1 : 0;
    if (first || theme !== this.theme) {
      if (!first && fade > 0 && !reducedMotion() && !this.soft) {
        const now = performance.now();
        this.kFrom = this.kNow(now);
        this.kTo = target;
        this.kT0 = now;
        this.fadeMs = fade;
      } else {
        this.kFrom = this.kTo = target;
        this.kT0 = 0;
      }
    }
    this.theme = theme;
    this.el.dataset.mode = cfg.mode;
    this.el.style.setProperty('--bg-o', String(cfg.intensity));
    this.applyImageOptics(clampWallpaperBlur(cfg.blur));
    if (cfg.mode === 'wallpaper') {
      this.disposeShader();
      this.mountWall();
      this.sendWallConfig();
      return;
    }
    this.unmountWall();
    if (cfg.mode === 'off' || cfg.mode === 'image') {
      this.disposeShader();
      if (cfg.mode === 'off') return;
      // A theme change does not change a loaded local wallpaper.
      if (this.imageReady) return;
      const r = await chrome.storage.local.get(BG_IMAGE_KEY);
      if (imageRead !== this.imageRead || this.cfg.mode !== 'image') return;
      const url = r[BG_IMAGE_KEY] as string | undefined;
      this.imageReady = !!url;
      this.img.style.backgroundImage = url ? `url(${JSON.stringify(url)})` : '';
      if (!url) this.el.dataset.mode = 'off';
      return;
    }
    let id: ShaderId = cfg.shader;
    if (cfg.mode === 'random') {
      if (first || prevMode !== 'random' || !this.current) {
        const prev = localStorage.getItem(LAST_KEY);
        const allowed = cfg.pool?.length ? SHADER_IDS.filter((s) => cfg.pool!.includes(s)) : SHADER_IDS;
        const pool = allowed.length > 1 ? allowed.filter((s) => s !== prev) : allowed;
        id = pool[Math.floor(Math.random() * pool.length)];
        localStorage.setItem(LAST_KEY, id);
      } else id = this.current;
    }
    const needsShader = id !== this.current || !this.prog;
    this.use(id);
    this.syncLens();
    if (!needsShader) this.draw(performance.now());
    this.loop();
  }

  get shader(): ShaderId | null { return this.current; }

  /** #31：换了背景图但设置没变（mode 本来就是 image）时，重新读一次存储 */
  reloadImage(): void {
    if (this.cfg?.mode !== 'image') return;
    this.imageReady = false;
    const imageRead = ++this.imageRead;
    void chrome.storage.local.get(BG_IMAGE_KEY).then((r) => {
      if (imageRead !== this.imageRead || this.cfg?.mode !== 'image') return;
      const url = r[BG_IMAGE_KEY] as string | undefined;
      this.imageReady = !!url;
      this.img.style.backgroundImage = url ? `url(${JSON.stringify(url)})` : '';
      this.el.dataset.mode = url ? 'image' : 'off';
    }).catch(() => { if (imageRead === this.imageRead) this.el.dataset.mode = 'off'; });
  }

  /** 让某个元素成为「液态玻璃」：背景着色器在它的位置做透镜折射（bubbbly GitHub Glass Card 的做法） */
  setLens(el: HTMLElement | null): void {
    this.lensEl?.removeAttribute('data-lens');
    this.lensEl = el;
    this.syncLens();
  }

  /** 滚动等让透镜位置变化时调用：下一帧立刻重画，不等 30fps 节拍 */
  redraw(): void {
    if (this.cached || this.lifetime.signal.aborted || reducedMotion() || this.pending ||
        !this.lensEl?.hasAttribute('data-lens') || document.hidden) return;
    const id = requestAnimationFrame(now => {
      if (this.pending !== id) return;
      this.pending = 0;
      // A normal background frame already includes lens placement.
      if (this.last !== now && !document.hidden && !this.holds.size) this.draw(now, true);
    });
    this.pending = id;
  }

  /** 没有显卡加速（SwiftShader / llvmpipe 等软件渲染）时：背景只画静止的一帧，不做玻璃透镜。
   *  软件合成下画布每变一次都要整张回读，动画和滚动时的透镜会把主线程拖到个位数帧率 */
  private soft = false;

  private syncLens(): void {
    const on = !this.soft && !reducedMotion() && !!this.lensEl && !!this.prog && (this.cfg?.mode === 'random' || this.cfg?.mode === 'fixed');
    this.lensEl?.toggleAttribute('data-lens', on);
  }

  private use(id: ShaderId): void {
    if (!this.gl) {
      this.gl = this.canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
      if (!this.gl) { this.el.dataset.mode = 'off'; return; }
      setupQuad(this.gl);
      this.soft = isSoftwareGl(this.gl);
      this.el.toggleAttribute('data-soft', this.soft);
    }
    if (id === this.current && this.prog) return;
    if (this.prog) this.gl.deleteProgram(this.prog.prog);
    if (id === 'gate') this.mountGate(); else this.unmountGate();
    if (this.current === 'flux') this.disposeFlux();
    this.prog = new ShaderProgram(this.gl, id);
    this.prog.bind();
    this.current = id;
    this.el.dataset.shader = id;
    this.resize();
  }

  /** 由 ResizeObserver 写入；还没回调时按视口算（背景铺满视口），避免读布局（v0.44） */
  private size: { w: number; h: number } | null = null;
  private resize(): void {
    const r = { width: this.size?.w || innerWidth, height: this.size?.h || innerHeight };
    // 背景本身很柔和：缓冲区最宽 640px，再由 CSS 放大，肉眼看不出差别，GPU 负担小很多
    const scale = Math.min(0.5, 640 / Math.max(1, r.width));
    const W = Math.max(1, Math.round(r.width * scale)), H = Math.max(1, Math.round(r.height * scale));
    if (this.canvas.width !== W) this.canvas.width = W;
    if (this.canvas.height !== H) this.canvas.height = H;
    this.gl?.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.gate?.resize(r.width, r.height);
    this.draw(performance.now());
  }

  /** 汇流：Canvas 2D 叠层（整像素清晰的点线），GL 只铺底色 */
  private gate: GateFlow | null = null;
  private gateT = 0;
  private focusEl: HTMLElement | null = null;
  private onGateClick = (e: PointerEvent): void => { if (e.isPrimary && this.raf && !reducedMotion()) this.gate?.explode(e.clientX, e.clientY); };
  /** 汇流款的汇聚点：元素中心（首页是搜索栏）；不设时是屏幕中心 */
  setFocus(el: HTMLElement | null): void { this.focusEl = el; }
  private mountGate(): void {
    if (this.gate) return;
    const g = new GateFlow();
    g.focus = () => {
      const el = this.focusEl;
      if (!el || !el.isConnected) return null;
      const r = el.getBoundingClientRect(), b = this.el.getBoundingClientRect();
      if (!r.width) return null;
      return { x: r.left + r.width / 2 - b.left, y: r.top + r.height / 2 - b.top };
    };
    this.gate = g;
    this.gateT = 0;
    this.el.insertBefore(g.canvas, this.img);
    const r = this.el.getBoundingClientRect();
    g.resize(r.width, r.height);
    window.addEventListener('pointerdown', this.onGateClick, { passive: true });
  }
  private unmountGate(): void {
    if (!this.gate) return;
    this.gate.dispose();
    this.gate = null;
    window.removeEventListener('pointerdown', this.onGateClick);
  }

  /** 上一帧画进纹理的着色器状态；滚动时着色器本身不动，只需要把纹理按新位置重新做一次透镜 */
  private texKey = '';
  private hadRect = false;

  private draw(now: number, moveOnly = false): void {
    if (this.cached || this.lifetime.signal.aborted || !this.gl || !this.prog || this.cfg.mode === 'off' || this.cfg.mode === 'image' || this.cfg.mode === 'wallpaper') return;
    const gl = this.gl, w = this.canvas.width, hh = this.canvas.height;
    const still = reducedMotion();
    const t = still ? 12 : (now - this.start) / 1000;
    const rect = this.lensRect();
    // 滚动触发、而玻璃一直在屏幕外：画面没有变化，什么都不用画
    if (moveOnly && !rect && !this.hadRect) return;
    this.hadRect = !!rect;
    // 有玻璃时由 GL 自己合成强度和遮罩（canvas 满不透明），没有时走原来的 CSS opacity + scrim
    this.el.toggleAttribute('data-composite', !!rect);
    const k = this.kNow(now);
    if (!rect) { this.texKey = ''; this.shade(w, hh, t, k); return; }
    this.lens ??= new GlassLens(gl);
    const key = `${this.current}|${w}x${hh}|${k}`;
    if (!moveOnly || this.texKey !== key) {
      this.shade(w, hh, t, k, () => this.lens!.target(w, hh));
      this.texKey = key;
    }
    this.lens.present(w, hh, rect, k, this.cfg.intensity);
  }

  /** 画一帧着色器。流光款先让 WebGPU 推进一帧，再把结果上传成纹理交给 GL 程序 */
  private shade(w: number, hh: number, t: number, k: number, bindTarget?: () => void): void {
    const prog = this.prog!;
    if (this.current === 'flux') this.stepFlux(w, hh, t, k);
    bindTarget?.();
    prog.bind();
    prog.draw(w, hh, t, k);
    if (this.gate) {
      // 原版按 60fps 每帧推进固定步长；这里按真实间隔折算，降到 30fps 时速度不变
      const now = performance.now();
      const step = this.gateT ? Math.min(4, (now - this.gateT) / (1000 / 60)) : 1;
      this.gateT = now;
      const still = reducedMotion();
      this.gate.render(still ? 0 : step, k, !still);
    }
  }

  private flux: FluxField | null = null;
  private fluxLoad: AbortController | null = null;
  private fluxFailed = false;
  private fluxTex: WebGLTexture | null = null;
  private disposeFlux(): void {
    this.fluxLoad?.abort();
    this.fluxLoad = null;
    this.flux?.dispose();
    this.flux = null;
    if (this.fluxTex) this.gl?.deleteTexture(this.fluxTex);
    this.fluxTex = null;
  }

  private disposeShader(): void {
    this.stop();
    this.unmountGate();
    this.disposeFlux();
    this.lens?.dispose();
    this.lens = null;
    if (this.prog) this.gl?.deleteProgram(this.prog.prog);
    this.prog = null;
    this.current = null;
    delete this.el.dataset.shader;
    this.el.removeAttribute('data-composite');
    this.syncLens();
  }

  private stepFlux(w: number, hh: number, t: number, k: number): void {
    const gl = this.gl!, prog = this.prog!;
    if (reducedMotion()) return;
    if (!this.flux) {
      if (this.soft || this.fluxLoad || this.fluxFailed || !('gpu' in navigator)) return;
      const load = this.fluxLoad = new AbortController();
      // 单独打包的 flux.js，只在选中流光时才下载/解析
      import(/* @vite-ignore */ chrome.runtime.getURL('flux.js'))
        .then(async (mod: { FluxField: new () => FluxField }) => {
          if (load.signal.aborted) return;
          const f = new mod.FluxField();
          load.signal.addEventListener('abort', () => f.dispose(), { once: true });
          const ok = await f.start();
          if (load.signal.aborted) return;
          if (!ok) { this.fluxFailed = true; f.dispose(); return; }
          this.flux = f;
          this.draw(performance.now());
        })
        .catch(() => { if (!load.signal.aborted) this.fluxFailed = true; })
        .finally(() => { if (this.fluxLoad === load) this.fluxLoad = null; });
      return;
    }
    const L = PALETTES.light.flux!, D = PALETTES.dark.flux!;
    const m = (a: readonly number[], b: readonly number[]) => a.map((v, i) => v + (b[i] - v) * k) as unknown as [number, number, number];
    const ok = this.flux.render(w, hh, t, { bg: m(L.bg, D.bg), c1: m(L.c[0], D.c[0]), c2: m(L.c[1], D.c[1]), c3: m(L.c[2], D.c[2]) }, k);
    if (!ok) { prog.tex = null; if (!this.flux.ready) { this.flux.dispose(); this.flux = null; this.fluxFailed = true; } return; }
    if (!this.fluxTex) {
      this.fluxTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.fluxTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fluxTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, this.flux.canvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    prog.tex = this.fluxTex;
  }

  /** 透镜元素在画布上的矩形（画布像素，y 向上）；不可见时返回 null */
  private lensRect(): { x: number; y: number; w: number; h: number; r: number; px: number } | null {
    const el = this.lensEl;
    if (!el || !el.hasAttribute('data-lens')) return null;
    const b = this.el.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (r.bottom < b.top || r.top > b.bottom || r.width < 2) return null;
    const k = this.canvas.width / Math.max(1, b.width);
    // 圆角只在换元素/尺寸变化时读一次：每帧 getComputedStyle 会在滚动中强制样式重算
    if (this.radFor !== el || this.radW !== r.width) { this.radFor = el; this.radW = r.width; this.rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 18; }
    const rad = this.rad;
    return { x: (r.left - b.left) * k, y: (b.bottom - r.bottom) * k, w: r.width * k, h: r.height * k, r: rad * k, px: k };
  }

  private radFor: HTMLElement | null = null;
  private radW = 0;
  private rad = 18;
  /** 正常时每个 rAF 都画：100/120/144Hz 不再被 60fps 上限截断，也不强凑 100fps 造成不均匀跳帧。 */
  private frameMs = 0;
  private nextFrame = 0;
  private slow = 0;
  private fastRun = 0;
  private rafTime = 0;
  private refreshMs = 1000 / 60;

  /**
   * 全屏等背景不可见的场景暂停。
   */
  private holds = new Set<string>();
  hold(reason: string, on: boolean): void {
    if (on === this.holds.has(reason)) return;
    if (on) { this.holds.add(reason); this.stop(); }
    else { this.holds.delete(reason); this.loop(); }
    this.sendWallPause();
  }

  private applyImageOptics(blur: number): void {
    this.el.style.setProperty('--bg-blur', `${blur}px`);
    this.el.style.setProperty('--bg-scale', blur > 0 ? (1 + blur * 0.005).toFixed(4) : '1');
  }

  private wallConfig(): StageConfig {
    return {
      wallpaperId: this.cfg?.wallpaperId ?? '',
      blur: clampWallpaperBlur(this.cfg?.blur),
      fit: this.cfg?.fit === 'contain' ? 'contain' : 'cover',
      rate: clampWallpaperRate(this.cfg?.rate),
      rotate: this.cfg?.rotate ?? 'off',
      ...this.wallPlaybackConfig(),
    };
  }

  private wallPlaybackConfig(): Pick<StageConfig, 'paused' | 'reducedMotion' | 'fpsCap'> {
    return {
      paused: document.hidden || this.holds.size > 0 || this.scrollPaused,
      reducedMotion: reducedMotion(),
      fpsCap: this.capMs ? Math.min(24, 1000 / this.capMs) : undefined,
    };
  }

  private postToWall(msg: ParentToStageMessage): void {
    if (!this.wall?.contentWindow || !this.wallReady || !this.wallOrigin) return;
    try { this.wall.contentWindow.postMessage(msg, this.wallOrigin); }
    catch { /* ignore */ }
  }

  private sendWallConfig(): void {
    if (this.cfg?.mode !== 'wallpaper' || !this.wallReady) return;
    const config = this.wallConfig();
    this.lastWallPlayback = `${config.paused}:${config.reducedMotion}:${config.fpsCap ?? ''}`;
    this.postToWall({ margin: 'wp-config', config });
  }

  private sendWallPause(): void {
    if (this.cfg?.mode !== 'wallpaper' || !this.wallReady) return;
    const next = this.wallPlaybackConfig();
    const key = `${next.paused}:${next.reducedMotion}:${next.fpsCap ?? ''}`;
    if (key === this.lastWallPlayback) return;
    this.lastWallPlayback = key;
    this.postToWall({ margin: 'wp-pause', ...next });
  }

  private onWallMessage = (event: MessageEvent<StageToParentMessage>): void => {
    if (!this.wall || event.source !== this.wall.contentWindow || event.origin !== this.wallOrigin) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.margin === 'wp-ready') {
      this.wallReady = true;
      this.lastWallPlayback = '';
      this.sendWallConfig();
    } else if (data.margin === 'wp-state') {
      this.trackWallPointer?.(data);
      if (this.cfg?.mode === 'wallpaper') {
        this.el.dataset.mode = data.status === 'empty' ? 'off' : 'wallpaper';
        if (data.status === 'paused' && data.reason === 'autoplay') this.armWallWake();
        else if (data.status === 'playing') this.disarmWallWake();
      }
    } else if (data.margin === 'wp-accent' && isWallpaperAccent(data.colors)) {
      dispatchEvent(new CustomEvent('margin:wallpaper-accent', { detail: data.colors }));
    }
  };

  private mountWall(): void {
    if (this.cached || this.wall) return;
    const stageUrl = chrome.runtime?.getURL?.('wallpaper-stage.html');
    if (!stageUrl) { this.el.dataset.mode = 'off'; return; }
    try { this.wallOrigin = new URL(stageUrl).origin; }
    catch { this.el.dataset.mode = 'off'; return; }
    this.wallReady = false;
    this.lastWallPlayback = '';
    const frame = document.createElement('iframe');
    frame.className = 'bg-wall';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.allow = 'autoplay';
    frame.addEventListener('load', () => {
      if (this.wall !== frame) return;
      this.wallReady = true;
      this.lastWallPlayback = '';
      this.sendWallConfig();
    });
    frame.src = stageUrl;
    this.wall = frame;
    this.trackWallPointer = trackWallpaperPointer(frame, this.wallOrigin);
    this.el.insertBefore(frame, this.img);
    const scroll = new AbortController();
    this.wallScroll = scroll;
    const options = { passive: true, signal: scroll.signal };
    window.addEventListener('scroll', this.onWallScroll, options);
    // 接管页的 .app 位于 Shadow DOM，滚动事件不会冒泡到 window。
    this.el.closest('.app')?.addEventListener('scroll', this.onWallScroll, options);
  }

  private onWallScroll = (): void => {
    if (!this.scrollPaused) {
      this.scrollPaused = true;
      this.sendWallPause();
    }
    clearTimeout(this.scrollTimer);
    this.scrollTimer = window.setTimeout(() => {
      this.scrollPaused = false;
      this.scrollTimer = 0;
      this.sendWallPause();
    }, 140);
  };

  private armWallWake(): void {
    if (this.wallWake) return;
    const ac = new AbortController();
    this.wallWake = ac;
    const wake = () => {
      this.disarmWallWake();
      this.postToWall({ margin: 'wp-wake' });
    };
    window.addEventListener('pointerdown', wake, { passive: true, once: true, signal: ac.signal });
    window.addEventListener('keydown', wake, { passive: true, once: true, signal: ac.signal });
  }

  private disarmWallWake(): void {
    this.wallWake?.abort();
    this.wallWake = null;
  }

  private unmountWall(): void {
    this.trackWallPointer?.();
    this.trackWallPointer = undefined;
    this.disarmWallWake();
    this.wallScroll?.abort();
    this.wallScroll = null;
    clearTimeout(this.scrollTimer);
    this.scrollTimer = 0;
    this.scrollPaused = false;
    this.lastWallPlayback = '';
    if (!this.wall) return;
    this.wall.remove();
    this.wall = null;
    this.wallReady = false;
  }
  /** 帧率上限（v0.43）：首屏之外背景大多被卡片盖住，降到 30fps */
  private capMs = 0;
  private caps = new Map<string, number>();
  cap(fps: number, reason = 'page'): void {
    if (Number.isFinite(fps) && fps > 0) this.caps.set(reason, 1000 / fps);
    else this.caps.delete(reason);
    const ms = Math.max(0, ...this.caps.values());
    if (ms === this.capMs) return;
    this.capMs = ms;
    this.sendWallPause();
    // 取消主动上限后下一帧就恢复，不等旧的 30fps deadline，也不把旧间隔当掉帧。
    this.nextFrame = this.last = 0;
  }

  private loop = (): void => {
    if (this.cached || this.lifetime.signal.aborted || this.soft || this.holds.size || this.el.dataset.mode === 'off') return;
    if (this.raf || !this.cfg || (this.cfg.mode !== 'random' && this.cfg.mode !== 'fixed') || document.hidden) return;
    if (reducedMotion() && !this.kT0) return;
    const generation = this.frameGeneration;
    const tick = (now: number) => {
      if (generation !== this.frameGeneration) return;
      this.raf = 0;
      // 开场盖住整页时不画，开场一结束接着画
      if (introActive()) { this.stop(); onIntroEnd(() => this.loop()); return; }
      // 用每次 rAF 的间隔估计屏幕节拍，包含被主动 cap 跳过的回调。
      // 只接受更快的节拍，避免连续掉帧反过来放宽检测阈值；暂停后重新采样。
      const rafGap = this.rafTime ? now - this.rafTime : 0;
      this.rafTime = now;
      if (rafGap > 1 && rafGap < this.refreshMs) this.refreshMs = rafGap;
      if (now + 0.1 >= this.nextFrame) {
        const gap = this.last ? now - this.last : 0;
        this.last = now;
        if (this.pending) { cancelAnimationFrame(this.pending); this.pending = 0; }
        const t0 = performance.now();
        this.draw(now);
        const cost = performance.now() - t0;
        // 主动 30fps 上限带来的间隔不是掉帧，不应把自适应档位也降到 30fps。
        // 高刷时也为页面布局与合成留出余量；CPU 提交时间不代表完整 GPU 耗时。
        const budget = Math.min(6, this.refreshMs * 0.6);
        const expected = Math.max(this.refreshMs, this.frameMs, this.capMs);
        // 降档后也把压力计数封顶，避免长时间高负载后需要数分钟才能开始恢复。
        if (cost > budget || (gap > 0 && gap < 200 && gap > expected * 1.8)) this.slow = Math.min(31, this.slow + 1); else this.slow = Math.max(0, this.slow - 0.25);
        if (this.slow > 30 && this.frameMs < 30) { this.frameMs = 1000 / 30; this.slow = 0; }
        // 30fps 在 100Hz 上必然交替占 3/4 个刷新周期，40ms 的正常间隔也应允许恢复。
        else if (this.frameMs > 30 && this.slow === 0 && gap > 0 && gap <= expected + this.refreshMs + 0.1) { this.fastRun++; if (this.fastRun > 600) { this.frameMs = 0; this.fastRun = 0; } }
        else this.fastRun = 0;
        // 只有主动限帧或慢机降级时才维护 deadline，累加而不按当前帧重新计时。
        const fm = Math.max(this.frameMs, this.capMs);
        if (fm) {
          if (!this.nextFrame || now - this.nextFrame > fm * 2) this.nextFrame = now;
          this.nextFrame += fm;
        } else this.nextFrame = 0;
      }
      if (reducedMotion() && !this.kT0) return;
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  };

  private stop(): void {
    this.frameGeneration++;
    cancelAnimationFrame(this.raf);
    cancelAnimationFrame(this.pending);
    this.pending = this.raf = 0;
    this.nextFrame = 0;
    this.last = this.rafTime = 0;
    this.refreshMs = 1000 / 60;
    this.fastRun = 0;
  }
}

/** 压缩上传的图片为 JPEG dataURL（最长边 2400px） */
export async function compressImage(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const c = document.createElement('canvas');
  try {
    const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  } finally {
    bmp.close();
  }
  return c.toDataURL('image/jpeg', 0.82);
}
