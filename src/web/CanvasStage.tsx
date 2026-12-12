import { useEffect, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import { renderCard } from '../core/renderer.ts';
import { TEMPLATES } from '../core/templates.ts';
import type { CardSpec, EditorialPalette } from '../core/types.ts';

interface CanvasStageProps {
  spec: CardSpec;
  palette: EditorialPalette;
  image: HTMLImageElement | null;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onUploadFile: (file: File) => void;
  onPanPhoto: (dx: number, dy: number) => void;
  onZoomPhoto: (nextZoom: number) => void;
}

export function CanvasStage({
  spec,
  palette,
  image,
  canvasRef,
  onUploadFile,
  onPanPhoto,
  onZoomPhoto,
}: CanvasStageProps) {
  const meta = TEMPLATES[spec.template];
  const [fontsReady, setFontsReady] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);
  const zoomRef = useRef(spec.photoZoom);
  zoomRef.current = spec.photoZoom;

  useEffect(() => {
    let active = true;
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (active) setFontsReady(true);
      });
    } else {
      setFontsReady(true);
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== meta.width) canvas.width = meta.width;
    if (canvas.height !== meta.height) canvas.height = meta.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderCard(ctx, spec, palette, image);
  }, [canvasRef, meta.width, meta.height, spec, palette, image, fontsReady]);

  // Smooth wheel zoom directly over the preview canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = -e.deltaY * 0.0012;
      const next = Math.max(0.5, Math.min(2.5, Number((zoomRef.current + delta).toFixed(2))));
      onZoomPhoto(next);
    };
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', handleWheel);
    };
  }, [canvasRef, image, onZoomPhoto]);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      onUploadFile(file);
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!image) return;
    dragOriginRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!dragOriginRef.current) return;
    const dx = (e.clientX - dragOriginRef.current.x) / 140;
    const dy = (e.clientY - dragOriginRef.current.y) / 140;
    dragOriginRef.current = { x: e.clientX, y: e.clientY };
    onPanPhoto(dx, dy);
  };

  const handlePointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!dragOriginRef.current) return;
    dragOriginRef.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const canPan = Boolean(image);

  return (
    <div
      className={`stage-pane ${isDragOver ? 'stage-pane--drag' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
    >
      <canvas
        ref={canvasRef}
        width={meta.width}
        height={meta.height}
        className={`preview-canvas preview-canvas--${spec.template} ${canPan ? 'preview-canvas--pannable' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        aria-label={meta.label}
      />
    </div>
  );
}
