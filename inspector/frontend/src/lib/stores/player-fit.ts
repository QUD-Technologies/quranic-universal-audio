/**
 * Phone shell player — one row, nothing truncated.
 *
 * The row is ▶ · reciter · surah · [tab actions] · speed · ⋯. The reciter
 * identity reports the width it needs (names alone, and the riwayah/style
 * corner on top), BottomPlayer measures what the row leaves it, and
 * `decideFit` gives up, in order: the riwayah/style corner; speed (moved into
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
}

const FIT_ALL: PlayerFit = { showTags: true, speedInMore: false, oneName: false };

export const playerIdentityWidths = writable<IdentityWidths>({ names: 0, oneName: 0, tags: 0 });
export const playerFit = writable<PlayerFit>(FIT_ALL);

/** `avail` = the identity's width while speed stays in the row; `speedRoom` =
 *  what moving speed into ⋯ gives back (its width + one gap). */
export function decideFit(avail: number, w: IdentityWidths, speedRoom: number): PlayerFit {
    if (w.names <= 0 || w.names + w.tags <= avail) return FIT_ALL;
    if (w.names <= avail) return { showTags: false, speedInMore: false, oneName: false };
    return { showTags: false, speedInMore: true, oneName: w.names > avail + speedRoom };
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
