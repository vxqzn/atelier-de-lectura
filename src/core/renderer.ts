import { relativeLuminance } from './color.ts';
import { drawPaperGrain } from './grain.ts';
import { drawStamp } from './stamps.ts';
import { TEMPLATES } from './templates.ts';
import type { CardSpec, EditorialPalette, PhotoFit } from './types.ts';
import { wrapText } from './wrap.ts';

const SERIF_DISPLAY = "'EB Garamond', Georgia, serif";
const SERIF_TEXT = "'Literata', Georgia, serif";

/** Pure cross-browser measurement for tracked strings (Unicode-safe for diacritics). */
function measureTrackedText(ctx: CanvasRenderingContext2D, text: string, trackingPx: number): number {
  const chars = [...text];
  if (chars.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < chars.length; i++) {
    total += ctx.measureText(chars[i]).width;
    if (i < chars.length - 1) total += trackingPx;
  }
  return total;
}

/** Pure cross-browser renderer for tracked strings. */
function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  trackingPx: number,
  align: 'left' | 'center' | 'right' = 'left',
): void {
  const chars = [...text];
  if (chars.length === 0) return;
  const totalW = measureTrackedText(ctx, text, trackingPx);

  let cursorX = x;
  if (align === 'center') cursorX = x - totalW / 2;
  else if (align === 'right') cursorX = x - totalW;

  ctx.save();
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    ctx.fillText(ch, cursorX, y);
    cursorX += ctx.measureText(ch).width + trackingPx;
  }
  ctx.restore();
}

/** Truncate text with an ellipsis so its tracked width fits maxWidth. */
function fitTrackedLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  trackingPx: number,
): string {
  if (measureTrackedText(ctx, text, trackingPx) <= maxWidth) return text;
  const chars = [...text];
  while (chars.length > 1 && measureTrackedText(ctx, `${chars.join('')}…`, trackingPx) > maxWidth) {
    chars.pop();
  }
  return `${chars.join('').trimEnd()}…`;
}

export interface ImagePlacement {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Pure image placement math supporting cover/contain fit, 0.5x..2.5x zoom,
 * and always-active X/Y panning inside the frame.
 */
export function computeImagePlacement(
  iw: number,
  ih: number,
  dw: number,
  dh: number,
  fit: PhotoFit,
  zoom: number,
  offsetX: number,
  offsetY: number,
): ImagePlacement {
  const safeIw = Math.max(1, iw);
  const safeIh = Math.max(1, ih);
  const containScale = Math.min(dw / safeIw, dh / safeIh);
  const coverScale = Math.max(dw / safeIw, dh / safeIh);
  const baseScale = fit === 'contain' ? containScale : coverScale;
  const clampedZoom = Math.max(0.5, Math.min(2.5, zoom));
  const scale = baseScale * clampedZoom;

  const drawW = safeIw * scale;
  const drawH = safeIh * scale;

  const panRangeX = drawW > dw ? (drawW - dw) / 2 : Math.max(dw * 0.25, (dw - drawW) / 2);
  const panRangeY = drawH > dh ? (drawH - dh) / 2 : Math.max(dh * 0.25, (dh - drawH) / 2);

  const clampedX = Math.max(-1, Math.min(1, offsetX));
  const clampedY = Math.max(-1, Math.min(1, offsetY));

  return {
    x: (dw - drawW) / 2 + clampedX * panRangeX,
    y: (dh - drawH) / 2 + clampedY * panRangeY,
    width: drawW,
    height: drawH,
  };
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  fit: PhotoFit,
  matColor: string,
  zoom: number,
  offsetX: number,
  offsetY: number,
  vignette: number,
  radius = 0,
): void {
  ctx.save();
  if (radius > 0) {
    ctx.beginPath();
    ctx.roundRect(dx, dy, dw, dh, radius);
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.rect(dx, dy, dw, dh);
    ctx.clip();
  }

  // Harmonized paper mat behind zoomed-out or letterboxed images
  ctx.fillStyle = matColor;
  ctx.fillRect(dx, dy, dw, dh);

  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const placement = computeImagePlacement(iw, ih, dw, dh, fit, zoom, offsetX, offsetY);

  ctx.drawImage(img, dx + placement.x, dy + placement.y, placement.width, placement.height);

  if (vignette > 0.01) {
    const grad = ctx.createRadialGradient(
      dx + dw / 2,
      dy + dh / 2,
      Math.min(dw, dh) * 0.28,
      dx + dw / 2,
      dy + dh / 2,
      Math.max(dw, dh) * 0.72,
    );
    grad.addColorStop(0, 'rgba(15, 12, 10, 0)');
    grad.addColorStop(1, `rgba(15, 12, 10, ${Math.min(0.65, vignette * 0.55).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(dx, dy, dw, dh);
  }

  ctx.restore();
}

function drawWhisperInsetBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  paperHex: string,
  radius = 0,
): void {
  const isDark = relativeLuminance(paperHex) < 0.4;
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(255, 250, 240, 0.08)' : 'rgba(25, 20, 15, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (radius > 0) ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, radius);
  else ctx.rect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.stroke();
  ctx.restore();
}

function drawPlaceholderPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  palette: EditorialPalette,
): void {
  ctx.save();
  ctx.fillStyle = palette.paperAlt;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = palette.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 12, y + 12, w - 24, h - 24);
  ctx.fillStyle = palette.inkMuted;
  ctx.font = `italic 400 24px ${SERIF_TEXT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Adu o fotografie sau coperta', x + w / 2, y + h / 2);
  ctx.restore();
}

function drawStarGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  fillMode: 'full' | 'half' | 'empty',
  palette: EditorialPalette,
): void {
  const buildPath = () => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.39;
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = cx + Math.cos(angle) * rad;
      const py = cy + Math.sin(angle) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  ctx.save();
  ctx.lineJoin = 'round';

  if (fillMode === 'empty' || fillMode === 'half') {
    ctx.save();
    ctx.globalAlpha = 0.45;
    buildPath();
    ctx.strokeStyle = palette.inkMuted;
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.restore();
  }

  if (fillMode === 'full') {
    buildPath();
    ctx.fillStyle = palette.accent;
    ctx.fill();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  } else if (fillMode === 'half') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - r - 2, cy - r - 2, r + 2, r * 2 + 4);
    ctx.clip();
    buildPath();
    ctx.fillStyle = palette.accent;
    ctx.fill();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawRatingRow(
  ctx: CanvasRenderingContext2D,
  rating: number,
  anchorX: number,
  cy: number,
  starRadius: number,
  gap: number,
  palette: EditorialPalette,
  align: 'left' | 'center' | 'right' = 'left',
): void {
  const totalW = 5 * starRadius * 2 + 4 * gap;
  let x0 = anchorX + starRadius;
  if (align === 'center') x0 = anchorX - totalW / 2 + starRadius;
  else if (align === 'right') x0 = anchorX - totalW + starRadius;

  for (let i = 0; i < 5; i++) {
    const diff = rating - i;
    const mode = diff >= 0.75 ? 'full' : diff >= 0.25 ? 'half' : 'empty';
    drawStarGlyph(ctx, x0 + i * (starRadius * 2 + gap), cy, starRadius, mode, palette);
  }
}

function drawHairline(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 1,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function parseMoodTags(raw: string): string[] {
  return raw
    .split(/[,·]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 4);
}

/**
 * Draw unified printer's colophon footer:
 * - Hairline at ruleY broken cleanly around centered miniature stamp (gapHalf = 26px).
 * - Unobstructed footer text row at footerY = ruleY + 42 in Literata 400.
 */
function drawColophonFooter(
  ctx: CanvasRenderingContext2D,
  spec: CardSpec,
  palette: EditorialPalette,
  leftX: number,
  rightX: number,
  ruleY: number,
  footerY: number,
  leftText: string,
  fontSize: number,
): void {
  const handle = spec.handle.trim();
  const hasStamp = spec.stamp !== 'none';
  if (!leftText && !handle && !hasStamp) return;

  const centerX = (leftX + rightX) / 2;
  if (hasStamp) {
    const gapHalf = 26;
    drawHairline(ctx, leftX, ruleY, centerX - gapHalf, ruleY, palette.rule, 1);
    drawHairline(ctx, centerX + gapHalf, ruleY, rightX, ruleY, palette.rule, 1);
    drawStamp(ctx, spec.stamp, centerX, ruleY, 22, palette.accent);
  } else {
    drawHairline(ctx, leftX, ruleY, rightX, ruleY, palette.rule, 1);
  }

  ctx.save();
  ctx.fillStyle = palette.inkMuted;
  ctx.font = `400 ${fontSize}px ${SERIF_TEXT}`;
  ctx.textBaseline = 'alphabetic';

  const handleW = handle ? ctx.measureText(handle).width + 36 : 0;
  const maxLeftW = Math.max(80, rightX - leftX - handleW);

  if (leftText) {
    ctx.textAlign = 'left';
    const fitted = fitTrackedLine(ctx, leftText, maxLeftW, 0);
    ctx.fillText(fitted, leftX, footerY);
  }

  if (handle) {
    ctx.textAlign = 'right';
    ctx.fillText(handle, rightX, footerY);
  }
  ctx.restore();
}

function renderPost(
  ctx: CanvasRenderingContext2D,
  spec: CardSpec,
  palette: EditorialPalette,
  img: HTMLImageElement | null,
): void {
  const W = 1080;
  const H = 1350;

  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, W, H);

  const padX = 68;
  const innerW = W - padX * 2;
  const imgX = spec.photoFramed ? padX : 0;
  const imgY = spec.photoFramed ? 64 : 0;
  const imgW = spec.photoFramed ? innerW : W;
  const imgH = spec.photoFramed ? 984 : 1048;

  if (img) {
    drawCoverImage(
      ctx,
      img,
      imgX,
      imgY,
      imgW,
      imgH,
      spec.photoFit,
      palette.paperAlt,
      spec.photoZoom,
      spec.photoOffsetX,
      spec.photoOffsetY,
      spec.vignetteAmount,
      spec.photoFramed ? 2 : 0,
    );
  } else {
    drawPlaceholderPanel(ctx, imgX, imgY, imgW, imgH, palette);
  }

  if (spec.photoFramed) {
    drawWhisperInsetBorder(ctx, imgX, imgY, imgW, imgH, palette.paper, 2);
  } else {
    ctx.fillStyle = palette.paper;
    ctx.fillRect(0, imgH, W, H - imgH);
    drawHairline(ctx, 0, imgH, W, imgH, palette.rule, 1);
  }

  // Title owns 100% full width (944px)
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = palette.ink;

  // Test 1-line fit at 58px; fallback to 2-line at 52px
  ctx.font = `500 58px ${SERIF_DISPLAY}`;
  const tracking58 = -0.012 * 58;
  const oneLineCheck = wrapText(
    spec.title,
    innerW,
    (s) => measureTrackedText(ctx, s, tracking58),
    3,
  );

  let authorY: number;
  if (oneLineCheck.length <= 1) {
    const titleY = 1134;
    drawTrackedText(ctx, oneLineCheck[0] ?? '', padX, titleY, tracking58, 'left');
    authorY = 1184;
  } else {
    ctx.font = `500 52px ${SERIF_DISPLAY}`;
    const tracking52 = -0.012 * 52;
    const twoLines = wrapText(
      spec.title,
      innerW,
      (s) => measureTrackedText(ctx, s, tracking52),
      2,
    );
    let ty = 1110;
    for (const line of twoLines) {
      drawTrackedText(ctx, line, padX, ty, tracking52, 'left');
      ty += 58;
    }
    authorY = 1212;
  }

  // Author row (tracked uppercase serif) + slender stars right-aligned
  const authorText = spec.author.trim().toUpperCase();
  if (authorText) {
    ctx.fillStyle = palette.inkMuted;
    ctx.font = `500 23px ${SERIF_DISPLAY}`;
    const authorTracking = 0.15 * 23;
    const maxAuthorW = spec.rating > 0 ? innerW - 156 : innerW;
    const fittedAuthor = fitTrackedLine(ctx, authorText, maxAuthorW, authorTracking);
    drawTrackedText(ctx, fittedAuthor, padX, authorY, authorTracking, 'left');
  }

  if (spec.rating > 0) {
    drawRatingRow(ctx, spec.rating, W - padX, authorY - 7, 9, 9, palette, 'right');
  }

  const leftFooter = [spec.pairing.trim(), spec.dateLabel.trim()].filter(Boolean).join('  ·  ');
  drawColophonFooter(ctx, spec, palette, padX, W - padX, 1254, 1296, leftFooter, 22);
}

function renderSlide(
  ctx: CanvasRenderingContext2D,
  spec: CardSpec,
  palette: EditorialPalette,
  img: HTMLImageElement | null,
): void {
  const W = 1080;
  const H = 1350;

  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, W, H);

  const padX = 88;
  ctx.textBaseline = 'alphabetic';

  // Running head: tracked kicker left, italic date right
  const kickerText = spec.kicker.trim().toUpperCase();
  if (kickerText) {
    ctx.fillStyle = palette.accent;
    ctx.font = `500 20px ${SERIF_TEXT}`;
    drawTrackedText(ctx, kickerText, padX, 96, 0.18 * 20, 'left');
  }
  if (spec.dateLabel.trim()) {
    ctx.fillStyle = palette.inkMuted;
    ctx.font = `italic 400 21px ${SERIF_TEXT}`;
    ctx.textAlign = 'right';
    ctx.fillText(spec.dateLabel.trim(), W - padX, 96);
  }
  drawHairline(ctx, padX, 122, W - padX, 122, palette.rule, 1);

  // Cover thumbnail + Book header block
  const thumbW = 208;
  const thumbH = 300;
  const thumbY = 162;

  if (img) {
    ctx.save();
    ctx.shadowColor = 'rgba(20, 16, 12, 0.13)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = palette.paperAlt;
    ctx.fillRect(padX, thumbY, thumbW, thumbH);
    ctx.restore();

    drawCoverImage(
      ctx,
      img,
      padX,
      thumbY,
      thumbW,
      thumbH,
      spec.photoFit,
      palette.paperAlt,
      spec.photoZoom,
      spec.photoOffsetX,
      spec.photoOffsetY,
      spec.vignetteAmount * 0.45,
      2,
    );
    drawWhisperInsetBorder(ctx, padX, thumbY, thumbW, thumbH, palette.paper, 2);
  } else {
    drawPlaceholderPanel(ctx, padX, thumbY, thumbW, thumbH, palette);
  }

  const infoX = 344;
  const infoW = W - padX - infoX;

  // Title (52px, or 46px fallback if 3 lines)
  ctx.fillStyle = palette.ink;
  ctx.font = `500 52px ${SERIF_DISPLAY}`;
  let titleTracking = -0.012 * 52;
  let titleLines = wrapText(spec.title, infoW, (s) => measureTrackedText(ctx, s, titleTracking), 3);
  let titleStep = 56;
  if (titleLines.length >= 3) {
    ctx.font = `500 46px ${SERIF_DISPLAY}`;
    titleTracking = -0.012 * 46;
    titleLines = wrapText(spec.title, infoW, (s) => measureTrackedText(ctx, s, titleTracking), 3);
    titleStep = 50;
  }

  let ty = 214;
  for (const line of titleLines) {
    drawTrackedText(ctx, line, infoX, ty, titleTracking, 'left');
    ty += titleStep;
  }
  const lastTitleY = ty - titleStep;

  let authorY = lastTitleY + 40;
  const authorText = spec.author.trim().toUpperCase();
  if (authorText) {
    ctx.fillStyle = palette.inkMuted;
    ctx.font = `500 22px ${SERIF_DISPLAY}`;
    const authorTracking = 0.15 * 22;
    const fittedAuthor = fitTrackedLine(ctx, authorText, infoW, authorTracking);
    drawTrackedText(ctx, fittedAuthor, infoX, authorY, authorTracking, 'left');
  } else {
    authorY = lastTitleY;
  }

  const ratingY = authorY + 38;
  if (spec.rating > 0) {
    drawRatingRow(ctx, spec.rating, infoX, ratingY, 10, 10, palette, 'left');
  }

  // Quiet italic moods separated by interpuncts (no #, no pill boxes)
  const moods = parseMoodTags(spec.moods);
  if (moods.length > 0) {
    ctx.fillStyle = palette.inkMuted;
    ctx.font = `italic 400 22px ${SERIF_TEXT}`;
    ctx.textAlign = 'left';
    const moodY = Math.min(thumbY + thumbH - 4, (spec.rating > 0 ? ratingY : authorY) + 42);
    const moodLine = fitTrackedLine(ctx, moods.join('  ·  '), infoW, 0);
    ctx.fillText(moodLine, infoX, moodY);
  }

  drawHairline(ctx, padX, 508, W - padX, 508, palette.rule, 1);

  // Dynamically balanced editorial body (y = 508 -> 1246)
  const quoteText = spec.quote.trim();
  const notesText = spec.notes.trim();

  let quoteLines: string[] = [];
  if (quoteText) {
    ctx.font = `italic 400 40px ${SERIF_DISPLAY}`;
    quoteLines = wrapText(`„${quoteText}”`, 860, (s) => ctx.measureText(s).width, 5);
  }

  let noteLines: string[] = [];
  const noteSize = quoteLines.length > 0 ? 28 : 31;
  const noteLeading = quoteLines.length > 0 ? 44 : 49;
  if (notesText) {
    ctx.font = `400 ${noteSize}px ${SERIF_TEXT}`;
    noteLines = wrapText(notesText, 780, (s) => ctx.measureText(s).width, quoteLines.length > 0 ? 6 : 9);
  }

  const quoteH = quoteLines.length > 0 ? quoteLines.length * 56 : 0;
  const midDividerH = quoteLines.length > 0 && noteLines.length > 0 ? 88 : 0;
  const notesH = noteLines.length > 0 ? noteLines.length * noteLeading : 0;
  const totalContentH = quoteH + midDividerH + notesH;

  let cursorY = 556 + Math.max(0, Math.round((642 - totalContentH) * 0.38));

  if (quoteLines.length > 0) {
    const firstBaselineY = cursorY;
    ctx.fillStyle = palette.ink;
    ctx.font = `italic 400 40px ${SERIF_DISPLAY}`;
    ctx.textAlign = 'left';
    for (const line of quoteLines) {
      ctx.fillText(line, padX + 34, cursorY);
      cursorY += 56;
    }
    const lastBaselineY = cursorY - 56;
    drawHairline(ctx, padX, firstBaselineY - 30, padX, lastBaselineY + 8, palette.accent, 2);
  }

  if (quoteLines.length > 0 && noteLines.length > 0) {
    const divY = cursorY - 56 + 44;
    drawHairline(ctx, padX, divY, padX + 56, divY, palette.accent, 1.5);
    cursorY = divY + 58;
  }

  if (noteLines.length > 0) {
    ctx.fillStyle = palette.ink;
    ctx.font = `400 ${noteSize}px ${SERIF_TEXT}`;
    ctx.textAlign = 'left';
    for (const line of noteLines) {
      ctx.fillText(line, padX, cursorY);
      cursorY += noteLeading;
    }
  }

  const leftFooter = spec.pairing.trim();
  drawColophonFooter(ctx, spec, palette, padX, W - padX, 1246, 1288, leftFooter, 22);
}

function renderStory(
  ctx: CanvasRenderingContext2D,
  spec: CardSpec,
  palette: EditorialPalette,
  img: HTMLImageElement | null,
): void {
  const W = 1080;
  const H = 1920;

  ctx.fillStyle = palette.paperAlt;
  ctx.fillRect(0, 0, W, H);

  // Archival stationery sheet inside IG safe zones
  const cardX = 84;
  const cardY = 224;
  const cardW = 912;
  const cardH = 1472;

  ctx.save();
  ctx.shadowColor = 'rgba(20, 16, 12, 0.1)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = palette.paper;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 2);
  ctx.fill();
  ctx.restore();

  const innerPad = 64;
  const contentX = cardX + innerPad;
  const contentW = cardW - innerPad * 2;
  ctx.textBaseline = 'alphabetic';

  // Open editorial running head (no pill button)
  const kickerText = spec.kicker.trim().toUpperCase();
  const dateText = spec.dateLabel.trim();
  if (kickerText) {
    ctx.fillStyle = palette.accent;
    ctx.font = `500 20px ${SERIF_TEXT}`;
    drawTrackedText(ctx, kickerText, contentX, 292, 0.18 * 20, 'left');
  }
  if (dateText) {
    ctx.fillStyle = palette.inkMuted;
    ctx.font = `italic 400 21px ${SERIF_TEXT}`;
    ctx.textAlign = 'right';
    ctx.fillText(dateText, cardX + cardW - innerPad, 292);
  }
  if (kickerText || dateText) {
    drawHairline(ctx, contentX, 316, cardX + cardW - innerPad, 316, palette.rule, 1);
  }

  // Centered portrait book cover / photo frame (540x740)
  const imgW = 540;
  const imgH = 740;
  const imgX = (W - imgW) / 2;
  const imgY = 352;

  if (img) {
    drawCoverImage(
      ctx,
      img,
      imgX,
      imgY,
      imgW,
      imgH,
      spec.photoFit,
      palette.paperAlt,
      spec.photoZoom,
      spec.photoOffsetX,
      spec.photoOffsetY,
      spec.vignetteAmount * 0.6,
      2,
    );
  } else {
    drawPlaceholderPanel(ctx, imgX, imgY, imgW, imgH, palette);
  }
  drawWhisperInsetBorder(ctx, imgX, imgY, imgW, imgH, palette.paper, 2);

  // Centered Title & Author
  const centerX = W / 2;
  ctx.fillStyle = palette.ink;
  ctx.font = `500 52px ${SERIF_DISPLAY}`;
  const titleTracking = -0.012 * 52;
  const titleLines = wrapText(
    spec.title,
    contentW,
    (s) => measureTrackedText(ctx, s, titleTracking),
    2,
  );
  let cy = 1166;
  for (const line of titleLines) {
    drawTrackedText(ctx, line, centerX, cy, titleTracking, 'center');
    cy += 58;
  }
  const lastTitleY = cy - 58;

  let authorY = lastTitleY + 52;
  const authorText = spec.author.trim().toUpperCase();
  if (authorText) {
    ctx.fillStyle = palette.inkMuted;
    ctx.font = `500 22px ${SERIF_DISPLAY}`;
    const authorTracking = 0.15 * 22;
    const fittedAuthor = fitTrackedLine(ctx, authorText, contentW, authorTracking);
    drawTrackedText(ctx, fittedAuthor, centerX, authorY, authorTracking, 'center');
  } else {
    authorY = lastTitleY;
  }

  // Hairline ribbon progress OR slender stars
  let cursorY = authorY + 44;
  if (spec.progress > 0 && spec.progress < 100) {
    const barW = 540;
    const barX = centerX - barW / 2;
    const fillW = (barW * spec.progress) / 100;
    const markX = barX + fillW;

    drawHairline(ctx, barX, cursorY, barX + barW, cursorY, palette.rule, 1.2);
    drawHairline(ctx, barX, cursorY, markX, cursorY, palette.accent, 2.5);

    // Rotated diamond reading marker
    ctx.save();
    ctx.translate(markX, cursorY);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(-4.5, -4.5, 9, 9);
    ctx.restore();

    ctx.fillStyle = palette.inkMuted;
    ctx.font = `italic 400 21px ${SERIF_TEXT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(spec.progress)}% citit`, centerX, cursorY + 36);
    cursorY += 48;
  } else if (spec.rating > 0) {
    drawRatingRow(ctx, spec.rating, centerX, cursorY + 6, 10, 10, palette, 'center');
    cursorY += 18;
  }

  // Centered pull quote
  const quoteSrc = spec.quote.trim();
  if (quoteSrc) {
    ctx.fillStyle = palette.ink;
    ctx.font = `italic 400 34px ${SERIF_DISPLAY}`;
    ctx.textAlign = 'center';
    const qLines = wrapText(`„${quoteSrc}”`, contentW - 24, (s) => ctx.measureText(s).width, 3);
    let qy = cursorY + 58;
    for (const line of qLines) {
      ctx.fillText(line, centerX, qy);
      qy += 48;
    }
  }

  drawColophonFooter(
    ctx,
    spec,
    palette,
    contentX,
    cardX + cardW - innerPad,
    1604,
    1648,
    spec.pairing.trim(),
    21,
  );
}

/**
 * Pure deterministic Canvas 2D compositor for Instagram Postare, Fișă, and Story.
 */
export function renderCard(
  ctx: CanvasRenderingContext2D,
  spec: CardSpec,
  palette: EditorialPalette,
  img: HTMLImageElement | null,
): void {
  const meta = TEMPLATES[spec.template];
  ctx.save();
  ctx.clearRect(0, 0, meta.width, meta.height);

  switch (spec.template) {
    case 'post':
      renderPost(ctx, spec, palette, img);
      break;
    case 'slide':
      renderSlide(ctx, spec, palette, img);
      break;
    case 'story':
      renderStory(ctx, spec, palette, img);
      break;
  }

  drawPaperGrain(ctx, meta.width, meta.height, spec.grainAmount, 2026);
  ctx.restore();
}
