import type { AyahBoundary } from '../recitation-animation/types';

const FALLBACK_CLIP_MS = 30_000;

/**
 * VBR clip window `[start, end]` for a play/seek at `targetMs`.
 *
 * `chapterEndMs` (the chapter file length, when known) is a floor on the clip
 * end: the clip's `ended` is read as end-of-chapter by the Dashboard gapless
 * advance, so a clip that stops short — ayah boundaries not loaded yet on a
 * first play (the 30 s fallback), or a tail after the last ayah — would skip
 * to the next surah mid-recitation.
 */
export function vbrCoveringRangeFor(
    targetMs: number,
    ayahs: AyahBoundary[],
    fallbackEndMs?: number,
    chapterEndMs?: number,
): [number, number] {
    const tailMs = chapterEndMs && chapterEndMs > 0 ? chapterEndMs : 0;
    if (ayahs.length === 0) {
        const start = Math.max(0, targetMs);
        return [start, Math.max(fallbackEndMs ?? start + FALLBACK_CLIP_MS, tailMs)];
    }

    const ayah = ayahCovering(targetMs, ayahs);
    const lastAyahEndMs = ayahs[ayahs.length - 1]?.endMs ?? ayah.endMs;
    return [ayah.startMs, Math.max(ayah.endMs, lastAyahEndMs, tailMs)];
}

function ayahCovering(targetMs: number, ayahs: AyahBoundary[]): AyahBoundary {
    const hit = ayahs.find((a) => targetMs >= a.startMs && targetMs < a.endMs);
    if (hit) return hit;
    return [...ayahs].reverse().find((a) => a.startMs <= targetMs) ?? ayahs[0]!;
}
