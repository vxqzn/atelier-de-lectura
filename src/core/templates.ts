import type { CardSpec, PaletteMode, StampId, TemplateId } from './types.ts';

export interface TemplateMeta {
  id: TemplateId;
  label: string;
  width: number;
  height: number;
}

export const TEMPLATES: Record<TemplateId, TemplateMeta> = {
  post: {
    id: 'post',
    label: 'Postare',
    width: 1080,
    height: 1350,
  },
  slide: {
    id: 'slide',
    label: 'Fisa',
    width: 1080,
    height: 1350,
  },
  story: {
    id: 'story',
    label: 'Story',
    width: 1080,
    height: 1920,
  },
};

export const TEMPLATE_ORDER: TemplateId[] = ['post', 'slide', 'story'];

export const PALETTE_MODES: Array<{ id: PaletteMode; label: string }> = [
  { id: 'hartie', label: 'Hartie' },
  { id: 'catifea', label: 'Catifea' },
  { id: 'pastel', label: 'Pastel' },
  { id: 'clasic', label: 'Clasic' },
];

export const STAMP_OPTIONS: Array<{ id: StampId; label: string }> = [
  { id: 'none', label: 'Fara' },
  { id: 'cafea', label: 'Cafea' },
  { id: 'musetel', label: 'Musetel' },
  { id: 'labuta', label: 'Labuta' },
  { id: 'fulg', label: 'Fulg' },
  { id: 'stea', label: 'Stea' },
];

export function createDefaultCardSpec(): CardSpec {
  return {
    version: 1,
    template: 'post',
    paletteMode: 'hartie',
    selectedSwatchIndex: null,
    title: 'O iarna printre pagini',
    author: 'Elena M. Voicu',
    kicker: 'RECENZIE',
    quote:
      'Unele carti nu te grabesc nicaieri; iti asaza o ceasca calda langa fereastra si te lasa sa asculti cum ninge.',
    notes:
      'O poveste blanda despre seri linistite, lucruri marunte care dau sens zilelor reci si bucuria de a reciti un capitol bun.',
    rating: 4.5,
    progress: 65,
    pairing: 'Latte cu scortisoara',
    moods: 'linistita, de iarna, calda',
    dateLabel: 'Decembrie 2026',
    handle: '@jurnal.de.lectura',
    photoFramed: true,
    photoFit: 'cover',
    photoZoom: 1,
    photoOffsetX: 0,
    photoOffsetY: 0,
    grainAmount: 0.3,
    vignetteAmount: 0.2,
    stamp: 'musetel',
  };
}
