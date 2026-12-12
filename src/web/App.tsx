import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import sampleCoverUrl from '../assets/sample-cover.jpg';
import samplePhotoUrl from '../assets/sample-photo.jpg';
import {
  buildEditorialPalette,
  DEFAULT_SWATCHES,
  extractSwatchesFromImage,
} from '../core/color.ts';
import { parseCardSpec } from '../core/schema.ts';
import {
  createDefaultCardSpec,
  STAMP_OPTIONS,
  TEMPLATE_ORDER,
  TEMPLATES,
} from '../core/templates.ts';
import type { CardSpec, ExtractedSwatch, TemplateId } from '../core/types.ts';
import { CanvasStage } from './CanvasStage.tsx';
import { PaletteBar } from './PaletteBar.tsx';

type InspectorTab = 'text' | 'foto' | 'stil';
type SampleChoice = 'photo' | 'cover' | 'custom' | 'none';

const SPEC_STORAGE_KEY = 'atelier-lectura:active-spec:v2';

const RATING_STEPS: Array<{ value: number; label: string }> = [
  { value: 0, label: '—' },
  { value: 1, label: '1' },
  { value: 1.5, label: '1,5' },
  { value: 2, label: '2' },
  { value: 2.5, label: '2,5' },
  { value: 3, label: '3' },
  { value: 3.5, label: '3,5' },
  { value: 4, label: '4' },
  { value: 4.5, label: '4,5' },
  { value: 5, label: '5' },
];

function loadInitialSpec(): CardSpec {
  try {
    const raw = localStorage.getItem(SPEC_STORAGE_KEY);
    if (raw) return parseCardSpec(raw);
  } catch {
    // ignore invalid storage
  }
  return createDefaultCardSpec();
}

export function App() {
  const [spec, setSpec] = useState<CardSpec>(() => loadInitialSpec());
  const [tab, setTab] = useState<InspectorTab>('text');
  const [sampleChoice, setSampleChoice] = useState<SampleChoice>(() =>
    spec.template === 'post' ? 'photo' : 'cover',
  );
  const [imageUrl, setImageUrl] = useState<string>(() =>
    spec.template === 'post' ? samplePhotoUrl : sampleCoverUrl,
  );
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [swatches, setSwatches] = useState<ExtractedSwatch[]>(DEFAULT_SWATCHES);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SPEC_STORAGE_KEY, JSON.stringify(spec));
    } catch {
      // ignore quota error
    }
  }, [spec]);

  useEffect(() => {
    if (!imageUrl) {
      setLoadedImage(null);
      setSwatches(DEFAULT_SWATCHES);
      return;
    }
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (!active) return;
      setLoadedImage(img);
      setSwatches(extractSwatchesFromImage(img, 6));
    };
    img.src = imageUrl;
    return () => {
      active = false;
    };
  }, [imageUrl]);

  const palette = useMemo(
    () => buildEditorialPalette(swatches, spec.paletteMode, spec.selectedSwatchIndex),
    [swatches, spec.paletteMode, spec.selectedSwatchIndex],
  );

  const updateSpec = useCallback((patch: Partial<CardSpec>) => {
    setSpec((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectTemplate = (template: TemplateId) => {
    const nextKicker =
      template === 'story' && spec.kicker === 'RECENZIE'
        ? 'IN LECTURA'
        : template === 'slide' && (spec.kicker === 'IN LECTURA' || spec.kicker === 'ÎN LECTURĂ' || spec.kicker === 'CITESC ACUM')
          ? 'RECENZIE'
          : spec.kicker;

    if (sampleChoice !== 'custom' && sampleChoice !== 'none') {
      if (template === 'post') {
        setSampleChoice('photo');
        setImageUrl(samplePhotoUrl);
      } else {
        setSampleChoice('cover');
        setImageUrl(sampleCoverUrl);
      }
    }

    updateSpec({ template, kicker: nextKicker });
  };

  const handleUploadFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setSampleChoice('custom');
          setImageUrl(reader.result);
          updateSpec({ photoZoom: 1, photoOffsetX: 0, photoOffsetY: 0, selectedSwatchIndex: null });
        }
      };
      reader.readAsDataURL(file);
    },
    [updateSpec],
  );

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleUploadFile(file);
    e.target.value = '';
  };

  const handlePanPhoto = useCallback((dx: number, dy: number) => {
    setSpec((prev) => ({
      ...prev,
      photoOffsetX: Math.max(-1, Math.min(1, prev.photoOffsetX + dx)),
      photoOffsetY: Math.max(-1, Math.min(1, prev.photoOffsetY + dy)),
    }));
  }, []);

  const handleZoomPhoto = useCallback((nextZoom: number) => {
    setSpec((prev) => ({
      ...prev,
      photoZoom: Math.max(0.5, Math.min(2.5, nextZoom)),
    }));
  }, []);

  const handleClearText = () => {
    updateSpec({
      title: '',
      author: '',
      kicker: '',
      quote: '',
      notes: '',
      rating: 0,
      progress: 0,
      pairing: '',
      moods: '',
      dateLabel: '',
      handle: '',
    });
    titleInputRef.current?.focus();
  };

  const handleDownloadPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const slug = (spec.title || 'card')
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '');
    const filename = `${slug || 'card'}-${spec.template}.png`;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));

    const isTouchPrimary = window.matchMedia('(pointer: coarse)').matches;
    if (isTouchPrimary && blob && typeof navigator.share === 'function') {
      const file = new File([blob], filename, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: spec.title || 'Atelier de Lectura' });
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
        }
      }
    }

    const link = document.createElement('a');
    link.download = filename;
    if (blob) {
      const url = URL.createObjectURL(blob);
      link.href = url;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else {
      link.href = canvas.toDataURL('image/png');
      link.click();
    }
  };

  return (
    <div className="studio-layout">
      <main className="studio-stage">
        <CanvasStage
          spec={spec}
          palette={palette}
          image={loadedImage}
          canvasRef={canvasRef}
          onUploadFile={handleUploadFile}
          onPanPhoto={handlePanPhoto}
          onZoomPhoto={handleZoomPhoto}
        />
      </main>

      <aside className="studio-sidebar" aria-label="Editor">
        <div className="sidebar-top">
          <div className="segmented segmented--3" role="tablist" aria-label="Format Instagram">
            {TEMPLATE_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={spec.template === id}
                className={`seg-btn ${spec.template === id ? 'seg-btn--active' : ''}`}
                onClick={() => handleSelectTemplate(id)}
              >
                {TEMPLATES[id].label}
              </button>
            ))}
          </div>

          <div className="tab-underline">
            <button
              type="button"
              className={`u-tab ${tab === 'text' ? 'u-tab--active' : ''}`}
              onClick={() => setTab('text')}
            >
              Text
            </button>
            <button
              type="button"
              className={`u-tab ${tab === 'foto' ? 'u-tab--active' : ''}`}
              onClick={() => setTab('foto')}
            >
              Foto
            </button>
            <button
              type="button"
              className={`u-tab ${tab === 'stil' ? 'u-tab--active' : ''}`}
              onClick={() => setTab('stil')}
            >
              Stil
            </button>
          </div>
        </div>

        <div className="sidebar-scroll">
          {tab === 'text' && (
            <div className="stack">
              <div className="field">
                <div className="field-row-label">
                  <label className="field-label" htmlFor="f-title">Titlu</label>
                  <button type="button" className="clear-link" onClick={handleClearText}>
                    Goleste textul
                  </button>
                </div>
                <input
                  ref={titleInputRef}
                  id="f-title"
                  type="text"
                  value={spec.title}
                  onChange={(e) => updateSpec({ title: e.target.value })}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="f-author">Autor</label>
                <input
                  id="f-author"
                  type="text"
                  value={spec.author}
                  onChange={(e) => updateSpec({ author: e.target.value })}
                />
              </div>

              {spec.template !== 'post' && (
                <div className="field">
                  <label className="field-label" htmlFor="f-kicker">Eticheta</label>
                  <input
                    id="f-kicker"
                    type="text"
                    value={spec.kicker}
                    onChange={(e) => updateSpec({ kicker: e.target.value })}
                  />
                </div>
              )}

              <div className="field">
                <span className="field-label">Nota (★)</span>
                <div className="rating-grid">
                  {RATING_STEPS.map((step) => (
                    <button
                      key={step.value}
                      type="button"
                      className={`rate-btn ${spec.rating === step.value ? 'rate-btn--active' : ''}`}
                      onClick={() => updateSpec({ rating: step.value })}
                    >
                      {step.label}
                    </button>
                  ))}
                </div>
              </div>

              {spec.template === 'story' && (
                <div className="field">
                  <div className="field-row-label">
                    <label className="field-label" htmlFor="f-progress">Progres</label>
                    <span className="mono-num">{spec.progress}%</span>
                  </div>
                  <input
                    id="f-progress"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={spec.progress}
                    onChange={(e) => updateSpec({ progress: Number(e.target.value) })}
                  />
                </div>
              )}

              {spec.template !== 'post' && (
                <div className="field">
                  <label className="field-label" htmlFor="f-quote">Citat</label>
                  <textarea
                    id="f-quote"
                    rows={3}
                    value={spec.quote}
                    onChange={(e) => updateSpec({ quote: e.target.value })}
                  />
                </div>
              )}

              {spec.template === 'slide' && (
                <>
                  <div className="field">
                    <label className="field-label" htmlFor="f-notes">Recenzie</label>
                    <textarea
                      id="f-notes"
                      rows={3}
                      value={spec.notes}
                      onChange={(e) => updateSpec({ notes: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="f-moods">Atmosfera</label>
                    <input
                      id="f-moods"
                      type="text"
                      value={spec.moods}
                      onChange={(e) => updateSpec({ moods: e.target.value })}
                    />
                  </div>
                </>
              )}

              <div className="field-2col">
                <div className="field">
                  <label className="field-label" htmlFor="f-pairing">Alaturi de</label>
                  <input
                    id="f-pairing"
                    type="text"
                    value={spec.pairing}
                    onChange={(e) => updateSpec({ pairing: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="f-date">Data</label>
                  <input
                    id="f-date"
                    type="text"
                    value={spec.dateLabel}
                    onChange={(e) => updateSpec({ dateLabel: e.target.value })}
                  />
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="f-handle">Semnatura (@)</label>
                <input
                  id="f-handle"
                  type="text"
                  value={spec.handle}
                  onChange={(e) => updateSpec({ handle: e.target.value })}
                  placeholder="@contul.tau"
                />
              </div>
            </div>
          )}

          {tab === 'foto' && (
            <div className="stack">
              <label className="upload-box">
                <span>Incarca fotografie</span>
                <input type="file" accept="image/*" onChange={handleFileInput} hidden />
              </label>

              <div className="field">
                <span className="field-label">Potrivire</span>
                <div className="segmented segmented--2">
                  <button
                    type="button"
                    className={`seg-btn ${spec.photoFit === 'cover' ? 'seg-btn--active' : ''}`}
                    onClick={() => updateSpec({ photoFit: 'cover', photoZoom: 1, photoOffsetX: 0, photoOffsetY: 0 })}
                  >
                    Umple
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${spec.photoFit === 'contain' ? 'seg-btn--active' : ''}`}
                    onClick={() => updateSpec({ photoFit: 'contain', photoZoom: 1, photoOffsetX: 0, photoOffsetY: 0 })}
                  >
                    Potriveste
                  </button>
                </div>
              </div>

              {spec.template === 'post' && (
                <div className="field">
                  <span className="field-label">Rama</span>
                  <div className="segmented segmented--2">
                    <button
                      type="button"
                      className={`seg-btn ${spec.photoFramed ? 'seg-btn--active' : ''}`}
                      onClick={() => updateSpec({ photoFramed: true })}
                    >
                      Cu rama
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${!spec.photoFramed ? 'seg-btn--active' : ''}`}
                      onClick={() => updateSpec({ photoFramed: false })}
                    >
                      Fara rama
                    </button>
                  </div>
                </div>
              )}

              <div className="field">
                <div className="field-row-label">
                  <label className="field-label" htmlFor="f-zoom">Zoom</label>
                  <div className="field-row-meta">
                    {(spec.photoZoom !== 1 || spec.photoOffsetX !== 0 || spec.photoOffsetY !== 0) && (
                      <button
                        type="button"
                        className="clear-link"
                        onClick={() => updateSpec({ photoZoom: 1, photoOffsetX: 0, photoOffsetY: 0 })}
                      >
                        Reseteaza
                      </button>
                    )}
                    <span className="mono-num">{spec.photoZoom.toFixed(2)}×</span>
                  </div>
                </div>
                <input
                  id="f-zoom"
                  type="range"
                  min={0.5}
                  max={2.5}
                  step={0.02}
                  value={spec.photoZoom}
                  onChange={(e) => updateSpec({ photoZoom: Number(e.target.value) })}
                />
              </div>

              <div className="field-2col">
                <div className="field">
                  <div className="field-row-label">
                    <label className="field-label" htmlFor="f-ox">Orizontal</label>
                    <span className="mono-num">{spec.photoOffsetX.toFixed(2)}</span>
                  </div>
                  <input
                    id="f-ox"
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={spec.photoOffsetX}
                    onChange={(e) => updateSpec({ photoOffsetX: Number(e.target.value) })}
                  />
                </div>
                <div className="field">
                  <div className="field-row-label">
                    <label className="field-label" htmlFor="f-oy">Vertical</label>
                    <span className="mono-num">{spec.photoOffsetY.toFixed(2)}</span>
                  </div>
                  <input
                    id="f-oy"
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={spec.photoOffsetY}
                    onChange={(e) => updateSpec({ photoOffsetY: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="field">
                <span className="field-label">Mostre</span>
                <div className="segmented segmented--3">
                  <button
                    type="button"
                    className={`seg-btn ${sampleChoice === 'photo' ? 'seg-btn--active' : ''}`}
                    onClick={() => {
                      setSampleChoice('photo');
                      setImageUrl(samplePhotoUrl);
                      updateSpec({ photoZoom: 1, photoOffsetX: 0, photoOffsetY: 0, selectedSwatchIndex: null });
                    }}
                  >
                    Foto
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${sampleChoice === 'cover' ? 'seg-btn--active' : ''}`}
                    onClick={() => {
                      setSampleChoice('cover');
                      setImageUrl(sampleCoverUrl);
                      updateSpec({ photoZoom: 1, photoOffsetX: 0, photoOffsetY: 0, selectedSwatchIndex: null });
                    }}
                  >
                    Coperta
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${sampleChoice === 'none' ? 'seg-btn--active' : ''}`}
                    onClick={() => {
                      setSampleChoice('none');
                      setImageUrl('');
                    }}
                  >
                    Fara
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'stil' && (
            <div className="stack">
              <PaletteBar
                swatches={swatches}
                selectedSwatchIndex={spec.selectedSwatchIndex}
                mode={spec.paletteMode}
                onSelectSwatch={(idx) => updateSpec({ selectedSwatchIndex: idx })}
                onSelectMode={(paletteMode) => updateSpec({ paletteMode })}
              />

              <div className="field">
                <div className="field-row-label">
                  <label className="field-label" htmlFor="f-grain">Granulatie</label>
                  <span className="mono-num">{Math.round(spec.grainAmount * 100)}%</span>
                </div>
                <input
                  id="f-grain"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={spec.grainAmount}
                  onChange={(e) => updateSpec({ grainAmount: Number(e.target.value) })}
                />
              </div>

              <div className="field">
                <div className="field-row-label">
                  <label className="field-label" htmlFor="f-vig">Vigneta</label>
                  <span className="mono-num">{Math.round(spec.vignetteAmount * 100)}%</span>
                </div>
                <input
                  id="f-vig"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={spec.vignetteAmount}
                  onChange={(e) => updateSpec({ vignetteAmount: Number(e.target.value) })}
                />
              </div>

              <div className="field">
                <span className="field-label">Ornament</span>
                <div className="stamp-grid">
                  {STAMP_OPTIONS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      className={`rate-btn ${spec.stamp === st.id ? 'rate-btn--active' : ''}`}
                      onClick={() => updateSpec({ stamp: st.id })}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="sidebar-bottom">
          <button type="button" className="download-btn" onClick={handleDownloadPng}>
            Salveaza imaginea
          </button>
        </div>
      </aside>
    </div>
  );
}
