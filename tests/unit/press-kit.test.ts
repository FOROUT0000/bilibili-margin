import { expect, it } from 'vitest';
import { Group } from 'three';
import { applyKit, draws } from '../../src/content/ui/records/press-kit.js';

const windowAt = (p: number, center: number, length = 18) =>
  [-2, -1, 0, 1, 2].map(offset => {
    const at = ((center + offset + length) % length) * 3;
    return { key: 'BVdemo:' + p + ':' + at, at };
  });

it('uses each of the 18 jackets once per part, including across wraparound and jumps', () => {
  const assign = draws();
  for (const p of [1, 2]) {
    const byKey = new Map<string, number>();
    for (const center of [0, 8, 4, 12, 17, 14, 9, 2, 0]) {
      const songs = windowAt(p, center);
      const kits = assign(songs);
      expect(new Set(kits.map(k => k.jacket)).size).toBe(5);
      songs.forEach((s, i) => {
        if (byKey.has(s.key)) expect(kits[i].jacket).toBe(byKey.get(s.key));
        byKey.set(s.key, kits[i].jacket);
      });
    }
    expect([...byKey.values()].sort((a, b) => a - b)).toEqual(Array.from({ length: 18 }, (_, i) => i));
  }
});

it('keeps the same kit when an image arrives and cycles the 18 variants on long playlists', () => {
  const assign = draws();
  for (let center = 0; center < 90; center++) {
    const songs = windowAt(4, center, 90);
    const results = assign(songs);
    expect(assign(songs.map(s => ({ ...s, pic: 'cover.jpg' })))).toEqual(results);
    for (const k of results) {
      for (const [v, limit] of [[k.jacket, 18], [k.rim, 6], [k.rail, 6], [k.catch, 6]]) {
        expect(Number.isInteger(v) && v >= 0 && v < limit).toBe(true);
      }
    }
  }
});

it('detaches inactive jacket meshes and restores the original mesh without duplication', () => {
  const root = new Group(), cover = new Group(), fixed = new Group();
  cover.name = 'Cover';
  root.add(cover);
  cover.add(fixed);
  const jackets = [0, 1, 2].map(part => {
    const g = new Group();
    g.userData = { slot: 'jacket', part };
    cover.add(g);
    return g;
  });
  for (const jacket of [0, 1, 2, 0, 0]) {
    applyKit(root, { jacket });
    expect(cover.children).toHaveLength(2);
    expect(cover.children[0]).toBe(fixed);
    expect(cover.children[1]).toBe(jackets[jacket]);
  }
});
