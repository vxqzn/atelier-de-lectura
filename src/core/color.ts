import type { EditorialPalette, ExtractedSwatch, PaletteMode } from './types.ts';

interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface Hsl {
  h: number;
  s: number;
  l: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 30, g: 28, b: 26 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHsl(r: number, g: number, b: number): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  h /= 6;

  return { h: h * 360, s, l };
}

export function hslToRgb(h: number, s: number, l: number): Rgb {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = clamp(s, 0, 1);
  const ln = clamp(l, 0, 1);

  if (sn === 0) {
    const v = Math.round(ln * 255);
    return { r: v, g: v, b: v };
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  return {
    r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hn) * 255),
    b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  };
}

export function hslToHex(h: number, s: number, l: number): string {
  const { r, g, b } = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

/** WCAG 2.1 relative luminance for a #RRGGBB hex string. */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const linear = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

/** WCAG 2.1 contrast ratio in [1, 21]. */
export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/** Adjust lightness of a color until it meets minRatio against bgHex. */
function ensureContrast(colorHex: string, bgHex: string, minRatio: number, preferLighter: boolean): string {
  if (contrastRatio(colorHex, bgHex) >= minRatio) return colorHex;
  const { r, g, b } = hexToRgb(colorHex);
  const hsl = rgbToHsl(r, g, b);

  // Try stepping toward target luminance pole
  const step = preferLighter ? 0.025 : -0.025;
  let l = hsl.l;
  for (let i = 0; i < 42; i++) {
    l = clamp(l + step, 0.02, 0.98);
    const candidate = hslToHex(hsl.h, hsl.s, l);
    if (contrastRatio(candidate, bgHex) >= minRatio) {
      return candidate;
    }
    if (l <= 0.02 || l >= 0.98) break;
  }

  // Fallback to opposite pole if requested direction couldn't reach ratio
  l = hsl.l;
  const altStep = -step;
  for (let i = 0; i < 42; i++) {
    l = clamp(l + altStep, 0.02, 0.98);
    const candidate = hslToHex(hsl.h, hsl.s * 0.65, l);
    if (contrastRatio(candidate, bgHex) >= minRatio) {
      return candidate;
    }
    if (l <= 0.02 || l >= 0.98) break;
  }

  return relativeLuminance(bgHex) > 0.5 ? '#181614' : '#F8F5EE';
}

interface ColorBucket {
  pixels: Rgb[];
}

/**
 * Pure Median-Cut color quantization over an RGBA pixel buffer.
 * Returns up to `count` dominant, visually distinct swatches sorted by richness & weight.
 */
export function extractSwatchesFromPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  count = 6,
): ExtractedSwatch[] {
  const totalPixels = Math.min(Math.floor(rgba.length / 4), width * height);
  const pixels: Rgb[] = [];
  const stride = Math.max(1, Math.floor(totalPixels / 4096));

  for (let i = 0; i < totalPixels; i += stride) {
    const off = i * 4;
    const a = rgba[off + 3];
    if (a < 128) continue;
    pixels.push({ r: rgba[off], g: rgba[off + 1], b: rgba[off + 2] });
  }

  if (pixels.length === 0) {
    return DEFAULT_SWATCHES.slice(0, count);
  }

  let buckets: ColorBucket[] = [{ pixels }];

  while (buckets.length < count) {
    // Pick largest splittable bucket with widest channel range
    let bestIdx = -1;
    let bestScore = -1;
    let bestChannel: 'r' | 'g' | 'b' = 'r';

    for (let i = 0; i < buckets.length; i++) {
      const pts = buckets[i].pixels;
      if (pts.length < 4) continue;
      let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
      for (const p of pts) {
        if (p.r < rMin) rMin = p.r;
        if (p.r > rMax) rMax = p.r;
        if (p.g < gMin) gMin = p.g;
        if (p.g > gMax) gMax = p.g;
        if (p.b < bMin) bMin = p.b;
        if (p.b > bMax) bMax = p.b;
      }
      const rSpan = rMax - rMin;
      const gSpan = gMax - gMin;
      const bSpan = bMax - bMin;
      const maxSpan = Math.max(rSpan, gSpan, bSpan);
      const score = maxSpan * Math.sqrt(pts.length);
      if (maxSpan > 8 && score > bestScore) {
        bestScore = score;
        bestIdx = i;
        bestChannel = rSpan >= gSpan && rSpan >= bSpan ? 'r' : gSpan >= bSpan ? 'g' : 'b';
      }
    }

    if (bestIdx === -1) break;
    const chosen = buckets[bestIdx].pixels.slice().sort((a, b) => a[bestChannel] - b[bestChannel]);
    const mid = Math.floor(chosen.length / 2);
    buckets.splice(bestIdx, 1, { pixels: chosen.slice(0, mid) }, { pixels: chosen.slice(mid) });
  }

  const swatches: ExtractedSwatch[] = buckets.map((bucket) => {
    let rs = 0, gs = 0, bs = 0;
    for (const p of bucket.pixels) {
      rs += p.r;
      gs += p.g;
      bs += p.b;
    }
    const n = bucket.pixels.length || 1;
    const r = Math.round(rs / n);
    const g = Math.round(gs / n);
    const b = Math.round(bs / n);
    return {
      hex: rgbToHex(r, g, b),
      r,
      g,
      b,
      weight: bucket.pixels.length / pixels.length,
    };
  });

  // Sort by perceptual richness * weight so balanced dominant tones lead
  swatches.sort((a, b) => {
    const ha = rgbToHsl(a.r, a.g, a.b);
    const hb = rgbToHsl(b.r, b.g, b.b);
    const sa = a.weight * (0.6 + ha.s * 0.8);
    const sb = b.weight * (0.6 + hb.s * 0.8);
    return sb - sa;
  });

  return swatches;
}

export const DEFAULT_SWATCHES: ExtractedSwatch[] = [
  { hex: '#A5633B', r: 165, g: 99, b: 59, weight: 0.25 },
  { hex: '#E6D6BE', r: 230, g: 214, b: 190, weight: 0.22 },
  { hex: '#3D2E25', r: 61, g: 46, b: 37, weight: 0.2 },
  { hex: '#7D8E7A', r: 125, g: 142, b: 122, weight: 0.14 },
  { hex: '#C99B6B', r: 201, g: 155, b: 107, weight: 0.11 },
  { hex: '#546477', r: 84, g: 100, b: 119, weight: 0.08 },
];

/** Draw an HTMLImageElement onto a 64x64 offscreen canvas and quantize its dominant colors. */
export function extractSwatchesFromImage(img: HTMLImageElement, count = 6): ExtractedSwatch[] {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return DEFAULT_SWATCHES;
  ctx.drawImage(img, 0, 0, 64, 64);
  const data = ctx.getImageData(0, 0, 64, 64).data;
  return extractSwatchesFromPixels(data, 64, 64, count);
}

/** Pick the richest mid-tone swatch as a default accent hue. */
function pickFocalSwatch(swatches: ExtractedSwatch[], selectedIdx: number | null): ExtractedSwatch {
  if (selectedIdx !== null && swatches[selectedIdx]) {
    return swatches[selectedIdx];
  }
  const list = swatches.length > 0 ? swatches : DEFAULT_SWATCHES;
  let best = list[0];
  let bestScore = -1;
  for (const sw of list) {
    const { s, l } = rgbToHsl(sw.r, sw.g, sw.b);
    const midBonus = 1 - Math.abs(l - 0.48) * 1.4;
    const score = (s * 1.6 + 0.25) * Math.max(0.2, midBonus) * (0.5 + sw.weight);
    if (score > bestScore) {
      bestScore = score;
      best = sw;
    }
  }
  return best;
}

/**
 * Synthesize a cohesive, WCAG-verified editorial palette from quantized swatches.
 * Guarantees paper-to-ink >= 7.0 (AAA) and paper-to-muted >= 4.5 (AA).
 */
export function buildEditorialPalette(
  swatches: ExtractedSwatch[],
  mode: PaletteMode,
  selectedSwatchIndex: number | null,
): EditorialPalette {
  const focal = pickFocalSwatch(swatches, selectedSwatchIndex);
  const focalHsl = rgbToHsl(focal.r, focal.g, focal.b);
  const h = focalHsl.h;
  const baseSat = clamp(focalHsl.s, 0.14, 0.72);

  let paper: string;
  let paperAlt: string;
  let rawInk: string;
  let rawMuted: string;
  let rawAccent: string;
  let rule: string;
  let isDark = false;

  switch (mode) {
    case 'catifea': {
      isDark = true;
      paper = hslToHex(h, clamp(baseSat * 0.42, 0.12, 0.34), 0.13);
      paperAlt = hslToHex(h, clamp(baseSat * 0.42, 0.12, 0.34), 0.18);
      rawInk = hslToHex(h, clamp(baseSat * 0.25, 0.08, 0.22), 0.93);
      rawMuted = hslToHex(h, clamp(baseSat * 0.22, 0.08, 0.22), 0.74);
      rawAccent = hslToHex(h, clamp(baseSat * 0.9, 0.35, 0.78), 0.68);
      rule = hslToHex(h, clamp(baseSat * 0.25, 0.1, 0.25), 0.3);
      break;
    }
    case 'pastel': {
      paper = hslToHex(h, clamp(baseSat * 0.45, 0.14, 0.36), 0.92);
      paperAlt = hslToHex(h, clamp(baseSat * 0.42, 0.12, 0.32), 0.87);
      rawInk = hslToHex(h, clamp(baseSat * 0.55, 0.14, 0.35), 0.16);
      rawMuted = hslToHex(h, clamp(baseSat * 0.38, 0.1, 0.28), 0.35);
      rawAccent = hslToHex(h, clamp(baseSat * 0.95, 0.35, 0.76), 0.4);
      rule = hslToHex(h, clamp(baseSat * 0.3, 0.1, 0.28), 0.76);
      break;
    }
    case 'clasic': {
      paper = '#FAF8F3';
      paperAlt = '#F0ECE2';
      rawInk = '#191816';
      rawMuted = '#59544D';
      rawAccent = hslToHex(h, clamp(baseSat * 0.95, 0.32, 0.72), 0.38);
      rule = '#D8D1C4';
      break;
    }
    case 'hartie':
    default: {
      const paperHue = focalHsl.s < 0.14 ? 38 : h;
      const paperSat = focalHsl.s < 0.14 ? 0.22 : clamp(baseSat * 0.3, 0.1, 0.24);
      paper = hslToHex(paperHue, paperSat, 0.948);
      paperAlt = hslToHex(paperHue, clamp(paperSat * 1.05, 0.1, 0.26), 0.902);
      rawInk = hslToHex(h, clamp(baseSat * 0.36, 0.1, 0.24), 0.14);
      rawMuted = hslToHex(h, clamp(baseSat * 0.28, 0.08, 0.22), 0.36);
      rawAccent = hslToHex(h, clamp(baseSat, 0.34, 0.78), 0.41);
      rule = hslToHex(paperHue, clamp(paperSat * 0.75, 0.08, 0.2), 0.82);
      break;
    }
  }

  const ink = ensureContrast(rawInk, paper, 7.0, isDark);
  const inkMuted = ensureContrast(rawMuted, paper, 4.5, isDark);
  const accent = ensureContrast(rawAccent, paper, 3.5, isDark);
  const accentInk = contrastRatio('#FFFDF9', accent) >= contrastRatio('#171513', accent) ? '#FFFDF9' : '#171513';

  return {
    paper,
    paperAlt,
    ink,
    inkMuted,
    accent,
    accentInk,
    rule,
    contrastRatio: Number(contrastRatio(paper, ink).toFixed(2)),
  };
}
