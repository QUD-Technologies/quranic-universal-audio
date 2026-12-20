/**
 * Phone shell player — one row, nothing truncated.
 *
 * The row is ▶ · reciter · surah · [tab actions] · speed · ⋯. The reciter
 * identity reports the width it needs (names alone, and the riwayah/style
 * corner on top), BottomPlayer measures what the row leaves it, and
 * `decideFit` gives up, in order: the tab's optional control (Mushaf full
 * screen, which stays in ⋯); the riwayah/style corner; speed (moved into
 * ⋯); the second name (only the locale's own language stays). The name itself
 * is never shortened — past that it wraps.
 *
 * Both inputs are intrinsic (content widths, and the row minus the controls
 * that never move), so a decision never feeds back into its own inputs.
 */
import { writable } from 'svelte/store';

/** Widths (px) the phone identity needs, its button chrome included. */
export interface IdentityWidths {
    /** Both names (+ the ⇄ hint). 0 until measured. */
    names: number;
    /** The locale's own name alone (+ the ⇄ hint). */
    oneName: number;
    /** Extra room for the riwayah/style corner, in its narrowest form. */
    tags: number;
}

export interface PlayerFit {
    showTags: boolean;
    speedInMore: boolean;
    /** Only the locale's own name — the other one would wrap the row tall. */
    oneName: boolean;
    /** The tab's optional control (`playerOptionalWanted`) gets a row cell. */
    optionalInRow: boolean;
}

const FIT_ALL: PlayerFit = { showTags: true, speedInMore: false, oneName: false, optionalInRow: true };

/** A tab sets this while it has an optional row control to offer (one 40px
 *  icon, marked `data-fit="optional"`); it shows only when `optionalInRow`. */
export const playerOptionalWanted = writable(false);
export const playerIdentityWidths = writable<IdentityWidths>({ names: 0, oneName: 0, tags: 0 });
export const playerFit = writable<PlayerFit>(FIT_ALL);

/** `avail` = the identity's width with speed in the row and no optional
 *  control; `cellRoom` = what one 40px cell takes (its width + one gap);
 *  `optional` = whether the tab offers an optional control. */
export function decideFit(avail: number, w: IdentityWidths, cellRoom: number, optional = false): PlayerFit {
    if (w.names <= 0) return FIT_ALL;
    if (w.names + w.tags <= avail - (optional ? cellRoom : 0)) return FIT_ALL;
    const fit = { showTags: false, speedInMore: false, oneName: false, optionalInRow: false };
    if (w.names + w.tags <= avail) return { ...fit, showTags: true };
    if (w.names <= avail) return fit;
    return { ...fit, speedInMore: true, oneName: w.names > avail + cellRoom };
}

/** Widest of `labels` drawn in `font` (a computed CSS font shorthand). */
export function widestText(font: string, labels: readonly string[]): number {
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return 0;
    ctx.font = font;
    let max = 0;
    for (const l of labels) max = Math.max(max, ctx.measureText(l).width);
    return Math.ceil(max);
}
