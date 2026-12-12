export type TemplateId = 'post' | 'slide' | 'story';

export type PaletteMode = 'hartie' | 'catifea' | 'pastel' | 'clasic';

export type StampId = 'none' | 'cafea' | 'musetel' | 'labuta' | 'fulg' | 'stea';

export type PhotoFit = 'cover' | 'contain';

export interface ExtractedSwatch {
  hex: string;
  r: number;
  g: number;
  b: number;
  weight: number;
}

export interface EditorialPalette {
  paper: string;
  paperAlt: string;
  ink: string;
  inkMuted: string;
  accent: string;
  accentInk: string;
  rule: string;
  contrastRatio: number;
}

export interface CardSpec {
  version: 1;
  template: TemplateId;
  paletteMode: PaletteMode;
  selectedSwatchIndex: number | null;
  title: string;
  author: string;
  kicker: string;
  quote: string;
  notes: string;
  rating: number;
  progress: number;
  pairing: string;
  moods: string;
  dateLabel: string;
  handle: string;
  photoFramed: boolean;
  photoFit: PhotoFit;
  photoZoom: number;
  photoOffsetX: number;
  photoOffsetY: number;
  grainAmount: number;
  vignetteAmount: number;
  stamp: StampId;
}
