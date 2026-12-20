// Read a small edge sample locally. Never request an alternate media URL for protected video.
export function attachVideoGlow(video: HTMLVideoElement, player: HTMLElement): () => void {
  const canvas = document.createElement('canvas');
  canvas.width = 12; canvas.height = 8;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return () => {};
  let timer = 0, visible = false, blocked = false;
  const clear = () => {
    clearTimeout(timer);
    player.removeAttribute('data-margin-glow');
    player.style.removeProperty('--margin-glow');
  };
  const sample = () => {
    clearTimeout(timer);
    if (!visible || document.hidden || blocked || !video.isConnected || video.ended || video.readyState < 2 ||
        document.fullscreenElement || document.documentElement.classList.contains('margin-listening-bg') ||
        !['normal', 'wide', undefined].includes(player.dataset.screen)) {
      clear();
      return;
    }
    try {
      ctx.drawImage(video, 0, 0, 12, 8);
      const pixels = ctx.getImageData(0, 0, 12, 8).data;
      const edge = (start: number, step: number, count: number) => {
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < count; i++) {
          const p = (start + i * step) * 4;
          r += pixels[p]; g += pixels[p + 1]; b += pixels[p + 2];
        }
        const alpha = Math.min(.48, Math.max(r, g, b) / count / 420);
        return `rgb(${Math.round(r/count)} ${Math.round(g/count)} ${Math.round(b/count)} / ${alpha.toFixed(2)})`;
      };
      player.style.setProperty('--margin-glow', [
        '0 -24px 70px -12px ' + edge(0, 1, 12), '0 24px 70px -12px ' + edge(84, 1, 12),
        '-24px 0 70px -12px ' + edge(0, 12, 8), '24px 0 70px -12px ' + edge(11, 12, 8),
      ].join(','));
      player.setAttribute('data-margin-glow', '');
      if (!video.paused) timer = window.setTimeout(sample, 200);
    } catch {
      blocked = true;
      clear();
    }
  };
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sample(); });
  observer.observe(player);
  const screen = new MutationObserver(sample);
  screen.observe(player, { attributes: true, attributeFilter: ['data-screen'] });
  const events = new AbortController();
  const opts = { signal: events.signal };
  document.addEventListener('visibilitychange', sample, opts);
  document.addEventListener('fullscreenchange', sample, opts);
  for (const type of ['playing', 'loadeddata', 'seeked', 'pause', 'ended']) video.addEventListener(type, sample, opts);
  video.addEventListener('emptied', () => { clear(); blocked = false; canvas.width = 12; }, opts);
  return () => { events.abort(); observer.disconnect(); screen.disconnect(); clear(); };
}
