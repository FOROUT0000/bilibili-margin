import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reduced = false;
vi.mock('../../src/content/motion', () => ({ uiReducedMotion: () => reduced }));

import { attachTabsIndicator, setBarStuck } from '../../src/content/ui/tabs-indicator';

interface FakeEl {
  className: string;
  dataset: Record<string, string>;
  style: Record<string, string>;
  attrs: Record<string, string>;
  offsetLeft: number;
  offsetTop: number;
  offsetWidth: number;
  offsetHeight: number;
  fontSize: number;
  removed: boolean;
  children: FakeEl[];
  parent: FakeEl | null;
  classList: {
    set: Set<string>;
    contains(c: string): boolean;
    toggle(c: string, force?: boolean): boolean;
  };
  setAttribute(k: string, v: string): void;
  getAttribute(k: string): string | null;
  prepend(el: FakeEl): void;
  append(...els: FakeEl[]): void;
  remove(): void;
  closest(sel: string): FakeEl | null;
  matches(sel: string): boolean;
  querySelector<T = FakeEl>(sel: string): T | null;
  querySelectorAll<T = FakeEl>(sel: string): T[];
  getBoundingClientRect(): { left: number; top: number; width: number; height: number; right: number; bottom: number };
  animate?: ReturnType<typeof vi.fn>;
}

function makeEl(classes: string[] = [], box = { left: 0, top: 0, width: 0, height: 0 }, fontSize = 16): FakeEl {
  const cls = new Set(classes);
  const el: FakeEl = {
    get className() { return [...cls].join(' '); },
    set className(v: string) {
      cls.clear();
      for (const token of v.split(/\s+/).filter(Boolean)) cls.add(token);
    },
    dataset: {},
    style: { transform: '', width: '', height: '', opacity: '', transformOrigin: '' },
    attrs: {},
    offsetLeft: box.left,
    offsetTop: box.top,
    offsetWidth: box.width,
    offsetHeight: box.height,
    fontSize,
    removed: false,
    children: [],
    parent: null,
    classList: {
      set: cls,
      contains: (c) => cls.has(c),
      toggle: (c, force) => {
        const next = force ?? !cls.has(c);
        if (next) cls.add(c);
        else cls.delete(c);
        return next;
      },
    },
    setAttribute(k, v) {
      el.attrs[k] = v;
      if (k === 'class') {
        cls.clear();
        for (const token of v.split(/\s+/).filter(Boolean)) cls.add(token);
      }
    },
    getAttribute(k) { return el.attrs[k] ?? null; },
    prepend(child) { child.parent = el; el.children.unshift(child); },
    append(...els) { for (const c of els) { c.parent = el; el.children.push(c); } },
    remove() { el.removed = true; if (el.parent) el.parent.children = el.parent.children.filter((c) => c !== el); },
    matches(sel) {
      return sel.split(',').some((part) => {
        const p = part.trim();
        if (p === '.bar.stuck') return cls.has('bar') && cls.has('stuck');
        if (p.startsWith('.')) return cls.has(p.slice(1));
        return false;
      });
    },
    closest(sel) {
      let cur: FakeEl | null = el;
      while (cur) {
        if (cur.matches(sel)) return cur;
        cur = cur.parent;
      }
      return null;
    },
    querySelector(sel) { return el.querySelectorAll(sel)[0] ?? null; },
    querySelectorAll(sel) {
      const out: FakeEl[] = [];
      const walk = (node: FakeEl, directOnly: boolean) => {
        for (const c of node.children) {
          const hit = sel === ':scope > .tab[aria-selected="true"]'
            ? c.classList.contains('tab') && c.attrs['aria-selected'] === 'true'
            : sel === ':scope > .tab'
              ? c.classList.contains('tab')
              : c.matches(sel);
          if (hit) out.push(c);
          if (!directOnly) walk(c, false);
        }
      };
      walk(el, sel.startsWith(':scope >'));
      return out as never;
    },
    getBoundingClientRect() {
      return {
        left: el.offsetLeft,
        top: el.offsetTop,
        width: el.offsetWidth,
        height: el.offsetHeight,
        right: el.offsetLeft + el.offsetWidth,
        bottom: el.offsetTop + el.offsetHeight,
      };
    },
  };
  return el;
}

describe('tabs-indicator & bar sticky morph', () => {
  const rafs: FrameRequestCallback[] = [];
  let moCallbacks: MutationCallback[] = [];

  beforeEach(() => {
    reduced = false;
    rafs.length = 0;
    moCallbacks = [];
    vi.stubGlobal('document', {
      createElement: () => makeEl(),
      addEventListener: vi.fn(),
      fonts: { ready: Promise.resolve() },
    });
    vi.stubGlobal('getComputedStyle', (el: FakeEl) => ({
      fontSize: `${el.fontSize}px`,
      paddingLeft: el.attrs['data-pad-x'] ?? '0px',
      paddingRight: el.attrs['data-pad-x'] ?? '0px',
      paddingTop: el.attrs['data-pad-top'] ?? '0px',
      paddingBottom: el.attrs['data-pad-bottom'] ?? '0px',
    }));
    vi.stubGlobal('MutationObserver', class {
      constructor(cb: MutationCallback) { moCallbacks.push(cb); }
      observe() {}
      disconnect() {}
    });
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      disconnect() {}
    });
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafs.push(cb);
      return rafs.length;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });

  afterEach(() => vi.unstubAllGlobals());

  it('snaps the last tab into a resized bar before a simultaneous sticky transition', () => {
    const bar = makeEl(['bar'], { left: 0, top: 0, width: 1440, height: 60 });
    const tabs = makeEl(['tabs']);
    const tab = makeEl(['tab'], { left: 304, top: 0, width: 96, height: 36 });
    tab.setAttribute('aria-selected', 'true');
    tabs.append(tab);
    bar.append(tabs);
    const indicator = attachTabsIndicator(tabs as unknown as HTMLElement);
    while (rafs.length) rafs.shift()!(16);
    expect(tabs.dataset.indAnim).toBe('on');

    bar.offsetWidth = 365;
    bar.classList.toggle('stuck', true);
    tab.offsetLeft = 204;
    tab.offsetWidth = 74;
    indicator.sync(true);
    expect(tabs.dataset.indAnim).toBeUndefined();
    expect(tabs.children[0].style.transform).toBe('translate3d(204px, 0px, 0)');
    while (rafs.length) rafs.shift()!(32);
    expect(tabs.dataset.indAnim).toBe('on');
    indicator.dispose();
  });

  it('tracks underline when unstuck, glides on tab switch, morphs to pill on stuck, and respects reduced motion', () => {
    const app = makeEl(['app', 'home']);
    const bar = makeEl(['bar']);
    const eyebrow = makeEl(['eyebrow']);
    const tabs = makeEl(['tabs'], { left: 0, top: 40, width: 320, height: 36 });
    const t1 = makeEl(['tab'], { left: 0, top: 0, width: 48, height: 36 }, 24);
    t1.setAttribute('aria-selected', 'true');
    const t2 = makeEl(['tab'], { left: 76, top: 0, width: 52, height: 36 }, 24);
    t2.setAttribute('aria-selected', 'false');
    tabs.append(t1, t2);
    bar.append(eyebrow, tabs);
    app.append(bar);

    const ind = attachTabsIndicator(tabs as unknown as HTMLElement);
    const pill = tabs.children[0];
    expect(pill.classList.contains('tabs-ind')).toBe(true);

    while (rafs.length) rafs.shift()!(16);
    expect(tabs.dataset.ind).toBe('ready');
    expect(tabs.dataset.indAnim).toBe('on');
    expect(pill.style.transform).toBe('translate3d(0px, 34px, 0)');
    expect(pill.style.width).toBe('48px');
    expect(pill.style.height).toBe('2px');

    // Switch tab
    t1.setAttribute('aria-selected', 'false');
    t2.setAttribute('aria-selected', 'true');
    moCallbacks.forEach((cb) => cb([], {} as MutationObserver));
    expect(pill.style.transform).toBe('translate3d(76px, 34px, 0)');
    expect(pill.style.width).toBe('52px');
    expect(pill.style.height).toBe('2px');

    // Morph to stuck capsule with WAAPI FLIP: layout shifts synchronously when .stuck toggles
    const animateSpy = vi.fn().mockReturnValue({ cancel() {}, onfinish: null, oncancel: null });
    tabs.animate = animateSpy;
    t1.animate = animateSpy;
    t2.animate = animateSpy;
    const origToggle = bar.classList.toggle;
    bar.classList.toggle = (c, force) => {
      const next = origToggle(c, force);
      if (c === 'stuck') {
        if (next) {
          tabs.offsetTop = 12; tabs.offsetWidth = 220; tabs.offsetHeight = 46;
          t1.offsetLeft = 4; t1.offsetTop = 4; t1.offsetWidth = 68; t1.offsetHeight = 38; t1.fontSize = 16;
          t2.offsetLeft = 82; t2.offsetTop = 4; t2.offsetWidth = 72; t2.offsetHeight = 38; t2.fontSize = 16;
        } else {
          tabs.offsetTop = 40; tabs.offsetWidth = 320; tabs.offsetHeight = 36;
          t1.offsetLeft = 0; t1.offsetTop = 0; t1.offsetWidth = 48; t1.offsetHeight = 36; t1.fontSize = 24;
          t2.offsetLeft = 76; t2.offsetTop = 0; t2.offsetWidth = 52; t2.offsetHeight = 36; t2.fontSize = 24;
        }
      }
      return next;
    };

    setBarStuck(bar as unknown as HTMLElement, true, ind);
    expect(bar.classList.contains('stuck')).toBe(true);
    expect(pill.style.transform).toBe('translate3d(82px, 4px, 0)');
    expect(pill.style.width).toBe('72px');
    expect(pill.style.height).toBe('38px');
    expect(tabs.dataset.indAnim).toBe('on');
    expect(animateSpy).toHaveBeenCalledTimes(3); // tabs + t1 + t2
    const t2Call = animateSpy.mock.calls.find(([frames]) => String(frames[0]?.transform ?? '').includes('scale(1.5)'));
    expect(t2Call).toBeTruthy();

    // Reduced motion skips FLIP animations
    animateSpy.mockClear();
    reduced = true;
    setBarStuck(bar as unknown as HTMLElement, false, ind);
    expect(bar.classList.contains('stuck')).toBe(false);
    expect(animateSpy).not.toHaveBeenCalled();

    ind.dispose();
    expect(pill.removed).toBe(true);
    expect(tabs.dataset.ind).toBeUndefined();
  });
});
