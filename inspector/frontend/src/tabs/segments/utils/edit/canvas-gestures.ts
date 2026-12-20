/**
 * Pointer gestures for the trim / split edit canvas — one code path for mouse,
 * pen and touch.
 *
 * - One pointer: press / move / release, reported in canvas px. The pointer is
 *   captured on press so a drag keeps tracking past the canvas edge.
 * - Two touch pointers: pinch zoom around the fingers' midpoint. Starting a
 *   pinch cancels any single-pointer drag in flight.
 * - Mouse wheel: zoom (skipped mid-drag).
 *
 * The edit canvas sets `touch-action: none` while editing (segments.css), so
 * the browser hands every finger movement to these handlers instead of
 * scrolling or zooming the page.
 */

import type { SegCanvas } from '../../types/segments-waveform';
import { TOUCH_HANDLE_HIT_RADIUS_CSS_PX, TRIM_HANDLE_HIT_RADIUS_PX } from '../constants';
import { wheelZoomFactor } from './trim-zoom';

export interface EditCanvasGestureHandlers {
    /** Primary pointer pressed at canvas-px `x`. */
    onDown(x: number, e: PointerEvent): void;
    /** Primary pointer moved (pressed or, for a mouse, hovering). */
    onMove(x: number, e: PointerEvent): void;
    /** Primary pointer released at canvas-px `x`. */
    onUp(x: number, e: PointerEvent): void;
    /** Gesture abandoned (pointercancel, or a second finger started a pinch). */
    onCancel(): void;
    /** Multiply the visible range by `factor` (< 1 zooms in) around `clientX`. */
    onZoom(clientX: number, factor: number): void;
    /** True while a handle drag is in flight (suppresses wheel zoom). */
    isDragging(): boolean;
}

/** Client x → canvas-px x (the canvas is CSS-scaled). */
export function canvasX(canvas: HTMLCanvasElement, clientX: number): number {
    const rect = canvas.getBoundingClientRect();
    return (clientX - rect.left) * (canvas.width / rect.width);
}

/** Handle hit radius in canvas px: mouse keeps the precise desktop radius,
 *  a finger gets a fingertip-sized one. */
export function handleHitRadius(canvas: HTMLCanvasElement, pointerType: string): number {
    if (pointerType !== 'touch') return TRIM_HANDLE_HIT_RADIUS_PX;
    const rect = canvas.getBoundingClientRect();
    const scale = rect.width > 0 ? canvas.width / rect.width : 1;
    return TOUCH_HANDLE_HIT_RADIUS_CSS_PX * scale;
}

/** Range multiplier for one pinch step: fingers spreading (dist grows) zoom in. */
export function pinchZoomFactor(prevDist: number, dist: number): number {
    if (prevDist <= 0 || dist <= 0) return 1;
    return prevDist / dist;
}

interface Pt { x: number; y: number }

function distance(a: Pt, b: Pt): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

export function attachEditCanvasGestures(
    canvas: SegCanvas,
    h: EditCanvasGestureHandlers,
): () => void {
    const touches = new Map<number, Pt>();
    let primaryId: number | null = null;
    let pinchDist = 0;

    function onPointerDown(e: PointerEvent): void {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (e.pointerType === 'touch') {
            touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (touches.size === 2) {
                if (primaryId !== null) h.onCancel();
                primaryId = null;
                const [a, b] = [...touches.values()] as [Pt, Pt];
                pinchDist = distance(a, b);
                return;
            }
            if (touches.size > 2) return;
        }
        primaryId = e.pointerId;
        canvas.setPointerCapture?.(e.pointerId);
        h.onDown(canvasX(canvas, e.clientX), e);
    }

    function onPointerMove(e: PointerEvent): void {
        if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
            touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (touches.size === 2) {
                const [a, b] = [...touches.values()] as [Pt, Pt];
                const dist = distance(a, b);
                const factor = pinchZoomFactor(pinchDist, dist);
                pinchDist = dist;
                if (factor !== 1) h.onZoom((a.x + b.x) / 2, factor);
                return;
            }
        }
        // A mouse hovering (no press) still reports moves for the cursor style.
        if (primaryId !== null && e.pointerId !== primaryId) return;
        if (primaryId === null && e.pointerType !== 'mouse') return;
        h.onMove(canvasX(canvas, e.clientX), e);
    }

    function onPointerUp(e: PointerEvent): void {
        touches.delete(e.pointerId);
        if (e.pointerId !== primaryId) return;
        primaryId = null;
        h.onUp(canvasX(canvas, e.clientX), e);
    }

    function onPointerCancel(e: PointerEvent): void {
        touches.delete(e.pointerId);
        if (e.pointerId !== primaryId) return;
        primaryId = null;
        h.onCancel();
    }

    function onPointerLeave(): void {
        if (primaryId === null) canvas.style.cursor = '';
    }

    function onWheel(e: WheelEvent): void {
        if (h.isDragging()) return;
        e.preventDefault();
        h.onZoom(e.clientX, wheelZoomFactor(e.deltaY));
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerCancel);
        canvas.removeEventListener('pointerleave', onPointerLeave);
        canvas.removeEventListener('wheel', onWheel);
    };
}
