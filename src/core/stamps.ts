import type { StampId } from './types.ts';

/**
 * Draw a miniature printer's colophon ornament centered at (cx, cy).
 * Uses refined 1.6px strokes for editorial print aesthetics.
 */
export function drawStamp(
  ctx: CanvasRenderingContext2D,
  stamp: StampId,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  if (stamp === 'none') return;

  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 24;
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (stamp) {
    case 'cafea': {
      ctx.save();
      ctx.rotate(-0.45);
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.2, 5.4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.quadraticCurveTo(0, -2.1, 6, 0);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'musetel': {
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3;
        ctx.save();
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.ellipse(0, -6.2, 2.2, 3.6, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'labuta': {
      // Main pad
      ctx.beginPath();
      ctx.ellipse(0, 3.2, 4.4, 3.3, 0, 0, Math.PI * 2);
      ctx.fill();
      // 4 tiny toes
      const toes: Array<[number, number]> = [
        [-5.2, -1.6],
        [-1.9, -4.4],
        [1.9, -4.4],
        [5.2, -1.6],
      ];
      for (const [tx, ty] of toes) {
        ctx.beginPath();
        ctx.arc(tx, ty, 1.55, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'fulg': {
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.moveTo(0, -8.5);
        ctx.lineTo(0, 8.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-2.2, -6);
        ctx.lineTo(0, -4.2);
        ctx.lineTo(2.2, -6);
        ctx.moveTo(-2.2, 6);
        ctx.lineTo(0, 4.2);
        ctx.lineTo(2.2, 6);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case 'stea': {
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.quadraticCurveTo(1.5, -1.5, 9, 0);
      ctx.quadraticCurveTo(1.5, 1.5, 0, 9);
      ctx.quadraticCurveTo(-1.5, 1.5, -9, 0);
      ctx.quadraticCurveTo(-1.5, -1.5, 0, -9);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}
