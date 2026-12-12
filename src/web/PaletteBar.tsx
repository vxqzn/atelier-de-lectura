import { PALETTE_MODES } from '../core/templates.ts';
import type { ExtractedSwatch, PaletteMode } from '../core/types.ts';

interface PaletteBarProps {
  swatches: ExtractedSwatch[];
  selectedSwatchIndex: number | null;
  mode: PaletteMode;
  onSelectSwatch: (idx: number | null) => void;
  onSelectMode: (mode: PaletteMode) => void;
}

export function PaletteBar({
  swatches,
  selectedSwatchIndex,
  mode,
  onSelectSwatch,
  onSelectMode,
}: PaletteBarProps) {
  return (
    <div className="stack-tight">
      <div className="field">
        <span className="field-label">Paleta</span>
        <div className="swatch-row">
          <button
            type="button"
            className={`swatch-auto ${selectedSwatchIndex === null ? 'swatch--selected' : ''}`}
            onClick={() => onSelectSwatch(null)}
          >
            Auto
          </button>
          {swatches.map((sw, idx) => (
            <button
              key={`${sw.hex}-${idx}`}
              type="button"
              className={`swatch-dot ${selectedSwatchIndex === idx ? 'swatch--selected' : ''}`}
              style={{ backgroundColor: sw.hex }}
              onClick={() => onSelectSwatch(idx)}
              aria-label={`Nuanta ${sw.hex}`}
            />
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label">Registru</span>
        <div className="segmented segmented--4">
          {PALETTE_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`seg-btn ${mode === m.id ? 'seg-btn--active' : ''}`}
              onClick={() => onSelectMode(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
