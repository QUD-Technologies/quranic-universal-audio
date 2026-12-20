/**
 * Round finger grip drawn on a trim handle / split cursor on touch screens.
 * The hit zone is already widened in `canvas-gestures.ts`; the grip shows
 * where to put the finger. Mouse users keep the bare 3px line.
 */
import { themeColor } from '../../../../lib/utils/canvas-theme';

/** Grip radius in CSS pixels. */
const GRIP_RADIUS_CSS_PX = 9;

function isCoarsePointer(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

export function drawTouchGrip(ctx: CanvasRenderingContext2D, x: number, height: number, color: string): void {
    if (!isCoarsePointer()) return;
    const cssWidth = ctx.canvas.clientWidth || ctx.canvas.width;
    const r = GRIP_RADIUS_CSS_PX * (ctx.canvas.width / cssWidth);
    const cx = Math.min(Math.max(x, r), ctx.canvas.width - r);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, height / 2, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, r / 5);
    ctx.strokeStyle = themeColor('--panel', '#1a2035');
    ctx.stroke();
    ctx.restore();
}
