import { createDefaultCardSpec, PALETTE_MODES, STAMP_OPTIONS, TEMPLATE_ORDER } from './templates.ts';
import type { CardSpec, PaletteMode, PhotoFit, StampId, TemplateId } from './types.ts';

const VALID_TEMPLATES = new Set<TemplateId>(TEMPLATE_ORDER);
const VALID_MODES = new Set<PaletteMode>(PALETTE_MODES.map((m) => m.id));
const VALID_STAMPS = new Set<StampId>(STAMP_OPTIONS.map((s) => s.id));
const VALID_FITS = new Set<PhotoFit>(['cover', 'contain']);

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || Number.isNaN(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function asStr(v: unknown, fallback: string, maxLen = 400): string {
  if (typeof v !== 'string') return fallback;
  return v.slice(0, maxLen);
}

/** Serialize a CardSpec to formatted JSON. */
export function serializeCardSpec(spec: CardSpec): string {
  return JSON.stringify(spec, null, 2);
}

/** Parse and validate an arbitrary JSON string into a safe CardSpec. */
export function parseCardSpec(rawJson: string): CardSpec {
  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('JSON invalid: așteptat un obiect CardSpec.');
  }

  const def = createDefaultCardSpec();
  const template = VALID_TEMPLATES.has(parsed.template as TemplateId)
    ? (parsed.template as TemplateId)
    : def.template;
  const paletteMode = VALID_MODES.has(parsed.paletteMode as PaletteMode)
    ? (parsed.paletteMode as PaletteMode)
    : def.paletteMode;
  const stamp = VALID_STAMPS.has(parsed.stamp as StampId) ? (parsed.stamp as StampId) : def.stamp;

  const swatchRaw = parsed.selectedSwatchIndex;
  const selectedSwatchIndex =
    typeof swatchRaw === 'number' && Number.isInteger(swatchRaw) && swatchRaw >= 0 && swatchRaw <= 5
      ? swatchRaw
      : null;

  return {
    version: 1,
    template,
    paletteMode,
    selectedSwatchIndex,
    title: asStr(parsed.title, def.title, 120),
    author: asStr(parsed.author, def.author, 100),
    kicker: asStr(parsed.kicker, def.kicker, 60),
    quote: asStr(parsed.quote, def.quote, 360),
    notes: asStr(parsed.notes, def.notes, 480),
    rating: clampNum(parsed.rating, 0, 5, def.rating),
    progress: clampNum(parsed.progress, 0, 100, def.progress),
    pairing: asStr(parsed.pairing, def.pairing, 80),
    moods: asStr(parsed.moods, def.moods, 120),
    dateLabel: asStr(parsed.dateLabel, def.dateLabel, 50),
    handle: asStr(parsed.handle, def.handle, 50),
    photoFramed: typeof parsed.photoFramed === 'boolean' ? parsed.photoFramed : def.photoFramed,
    photoFit: VALID_FITS.has(parsed.photoFit as PhotoFit) ? (parsed.photoFit as PhotoFit) : def.photoFit,
    photoZoom: clampNum(parsed.photoZoom, 0.5, 2.5, def.photoZoom),
    photoOffsetX: clampNum(parsed.photoOffsetX, -1, 1, def.photoOffsetX),
    photoOffsetY: clampNum(parsed.photoOffsetY, -1, 1, def.photoOffsetY),
    grainAmount: clampNum(parsed.grainAmount, 0, 1, def.grainAmount),
    vignetteAmount: clampNum(parsed.vignetteAmount, 0, 1, def.vignetteAmount),
    stamp,
  };
}
