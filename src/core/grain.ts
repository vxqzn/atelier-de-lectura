/** Deterministic Mulberry32 PRNG for repeatable analog paper grain. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0 || 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let cachedTile: HTMLCanvasElement | null = null;
let cachedSeed = -1;

function getGrainTile(seed: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedTile && cachedSeed === seed) return cachedTile;

  const size = 160;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  const img = tctx.createImageData(size, size);
  const data = img.data;
  const rng = mulberry32(seed);

  for (let i = 0; i < data.length; i += 4) {
    const v = rng() > 0.5 ? 255 : 0;
    const alpha = Math.floor(rng() * 28);
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = alpha;
  }

  tctx.putImageData(img, 0, 0);
  cachedTile = tile;
  cachedSeed = seed;
  return tile;
}

/** Composite subtle procedural paper/film grain across the active canvas. */
export function drawPaperGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  intensity: number,
  seed = 2026,
): void {
  if (intensity <= 0.01) return;
  const tile = getGrainTile(seed);
  if (!tile) return;

  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;

  ctx.save();
  ctx.globalAlpha = Math.min(0.45, intensity * 0.42);
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
