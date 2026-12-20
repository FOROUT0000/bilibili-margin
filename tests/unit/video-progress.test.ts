import { describe, expect, it } from 'vitest';
import {
  calculateCollectionProgress,
  calculateSingleProgress,
  formatProgressDuration,
  parseDuration,
} from '../../src/content/video-progress-core';

describe('video progress', () => {
  it('parses Bilibili duration labels in mm:ss and hh:mm:ss forms', () => {
    expect(parseDuration('05:00')).toBe(300);
    expect(parseDuration('24:11:06')).toBe(24 * 3600 + 11 * 60 + 6);
    expect(parseDuration('准备中')).toBe(0);
    expect(parseDuration('')).toBe(0);
    expect(parseDuration('1:2:3:4')).toBe(0);
  });

  it('formats progress durations with and without hours', () => {
    expect(formatProgressDuration(0)).toBe('0:00');
    expect(formatProgressDuration(125)).toBe('2:05');
    expect(formatProgressDuration(3600 + 11 * 60 + 6)).toBe('1:11:06');
    expect(formatProgressDuration(Number.NaN)).toBe('0:00');
  });

  it('calculates ordinary single-video progress from current playback time', () => {
    expect(calculateSingleProgress({ title: ' 普通 视频 ', durationSeconds: 600, currentTimeSeconds: 150 }))
      .toEqual({
        kind: 'single',
        title: '普通 视频',
        episodes: [],
        currentIndex: 0,
        totalSeconds: 600,
        watchedSeconds: 150,
        percent: 25,
      });
    expect(calculateSingleProgress({ title: '视频', durationSeconds: 600, currentTimeSeconds: 999 })?.percent).toBe(100);
    expect(calculateSingleProgress({ title: '视频', durationSeconds: 0, currentTimeSeconds: 10 })).toBeNull();
  });

  it('adds durations before the active episode when calculating collection progress', () => {
    const episodes = [
      { title: '第一课', durationSeconds: 300 },
      { title: '第二课', durationSeconds: 600 },
      { title: '第三课', durationSeconds: 240 },
    ];
    const snapshot = calculateCollectionProgress({
      title: '课程示例',
      episodes,
      currentIndex: 1,
      currentTimeSeconds: 120,
    });
    expect(snapshot).toMatchObject({
      kind: 'collection',
      title: '课程示例',
      currentIndex: 1,
      totalSeconds: 1140,
      watchedSeconds: 420,
    });
    expect(snapshot!.percent).toBeCloseTo((420 / 1140) * 100);

    const clamped = calculateCollectionProgress({
      title: '课程示例',
      episodes,
      currentIndex: 1,
      currentTimeSeconds: 9999,
    });
    expect(clamped).toMatchObject({ watchedSeconds: 900, percent: (900 / 1140) * 100 });
    expect(calculateCollectionProgress({ title: '空', episodes: [], currentIndex: 0, currentTimeSeconds: 0 })).toBeNull();
  });
});
