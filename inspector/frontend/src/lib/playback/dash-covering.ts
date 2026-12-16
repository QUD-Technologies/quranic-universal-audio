import { get } from 'svelte/store';

import { recitationAyahs } from '../recitation-animation/recitation-settings';
import { playerContext } from '../stores/player-context';
import { dashPort } from './dash-port';
import { vbrCoveringRangeFor } from './vbr-covering';

/** Slack past the manifest chapter length — `duration_sec` is whole seconds,
 *  and ffmpeg simply stops at EOF, so over-asking is free. */
const CHAPTER_TAIL_MARGIN_MS = 1_000;

/** Chapter file end for the VBR clip floor: the manifest duration seeded into
 *  `playerContext` at chapter load (clip loads never overwrite it). */
function chapterEndMs(): number | undefined {
    const d = get(playerContext).durationMs;
    return d > 0 ? d + CHAPTER_TAIL_MARGIN_MS : undefined;
}

/** Dashboard-port VBR clip window for a play/seek at `targetMs` — always runs
 *  to the chapter end so the clip's `ended` is the chapter's. */
export function dashVbrCoveringRangeFor(targetMs: number, fallbackEndMs?: number): [number, number] {
    return vbrCoveringRangeFor(targetMs, get(recitationAyahs), fallbackEndMs, chapterEndMs());
}

export function ensureDashCovering(targetMs: number): void {
    if (!dashPort.source) return;
    if (!dashPort.source.vbr) {
        dashPort.loadCovering(0, Number.POSITIVE_INFINITY);
        return;
    }
    dashPort.loadCovering(...dashVbrCoveringRangeFor(targetMs));
}

export function ensureDashCoveringRange(startMs: number, endMs: number): void {
    if (!dashPort.source) return;
    if (!dashPort.source.vbr) {
        dashPort.loadCovering(0, Number.POSITIVE_INFINITY);
        return;
    }
    dashPort.loadCovering(...dashVbrCoveringRangeFor(startMs, endMs));
}
