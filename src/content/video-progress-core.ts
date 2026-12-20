export interface VideoEpisode {
  title: string;
  durationSeconds: number;
}

export interface VideoProgressSnapshot {
  kind: 'single' | 'collection';
  title: string;
  episodes: VideoEpisode[];
  currentIndex: number;
  totalSeconds: number;
  watchedSeconds: number;
  percent: number;
}

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

export function normalizeProgressTitle(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

export function parseDuration(value: unknown): number {
  const parts = normalizeProgressTitle(value).match(/\d+/g);
  if (!parts || parts.length < 2 || parts.length > 3) return 0;

  const numbers = parts.map(Number);
  if (numbers.some((number) => !Number.isFinite(number))) return 0;
  return numbers.reduce((total, number) => total * 60 + number, 0);
}

export function formatProgressDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  const pad = (number: number) => String(number).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

export function calculateSingleProgress(input: {
  title: string;
  durationSeconds: number;
  currentTimeSeconds: number;
}): VideoProgressSnapshot | null {
  const durationSeconds = Number.isFinite(input.durationSeconds) && input.durationSeconds > 0 ? input.durationSeconds : 0;
  if (!durationSeconds) return null;

  const currentTimeSeconds = Number.isFinite(input.currentTimeSeconds) ? input.currentTimeSeconds : 0;
  const watchedSeconds = clamp(currentTimeSeconds, 0, durationSeconds);
  const percent = clamp((watchedSeconds / durationSeconds) * 100, 0, 100);

  return {
    kind: 'single',
    title: normalizeProgressTitle(input.title),
    episodes: [],
    currentIndex: 0,
    totalSeconds: durationSeconds,
    watchedSeconds,
    percent,
  };
}

export function calculateCollectionProgress(input: {
  title: string;
  episodes: VideoEpisode[];
  currentIndex: number;
  currentTimeSeconds: number;
}): VideoProgressSnapshot | null {
  if (!input.episodes.length) return null;

  const episodes = input.episodes.map((episode) => ({
    title: normalizeProgressTitle(episode.title),
    durationSeconds: Number.isFinite(episode.durationSeconds) && episode.durationSeconds > 0 ? episode.durationSeconds : 0,
  }));
  if (episodes.some((episode) => !episode.title || !episode.durationSeconds)) return null;

  const totalSeconds = episodes.reduce((total, episode) => total + episode.durationSeconds, 0);
  if (!totalSeconds) return null;

  const currentIndex = clamp(Math.trunc(Number.isFinite(input.currentIndex) ? input.currentIndex : 0), 0, episodes.length - 1);
  const prefixSeconds = episodes
    .slice(0, currentIndex)
    .reduce((total, episode) => total + episode.durationSeconds, 0);
  const currentTimeSeconds = Number.isFinite(input.currentTimeSeconds) ? input.currentTimeSeconds : 0;
  const currentEpisodeSeconds = clamp(currentTimeSeconds, 0, episodes[currentIndex].durationSeconds);
  const watchedSeconds = Math.min(totalSeconds, prefixSeconds + currentEpisodeSeconds);
  const percent = clamp((watchedSeconds / totalSeconds) * 100, 0, 100);

  return {
    kind: 'collection',
    title: normalizeProgressTitle(input.title),
    episodes,
    currentIndex,
    totalSeconds,
    watchedSeconds,
    percent,
  };
}
