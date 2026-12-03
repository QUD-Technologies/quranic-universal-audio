/**
 * Juz' (ajzāʾ) helpers for the Timestamps shuffle range.
 *
 * The boundaries come from the backend (`/api/juz-starts`), which reads them
 * from the Quran data pack it already holds — one source, no FE copy. They use
 * Hafs verse numbering: shard refs of a non-Hafs edition carry that edition's
 * native numbering, so a boundary there can sit a verse or two off — fine for a
 * shuffle range.
 */
import { fetchJson } from '../api';

export const JUZ_COUNT = 30;
const LAST_SURAH = 114;

/** `[surah, ayah]` each juz' opens on, index 0 = juz' 1. */
export type JuzStarts = readonly (readonly [number, number])[];

/** All juz' numbers, 1..30. */
export const ALL_JUZ: readonly number[] = Array.from({ length: JUZ_COUNT }, (_, i) => i + 1);

let pending: Promise<JuzStarts> | null = null;

/** The juz' starts, fetched once per session; a failed load retries on the next call. */
export function loadJuzStarts(): Promise<JuzStarts> {
    if (!pending) {
        pending = fetchJson<[number, number][]>('/api/juz-starts');
        pending.catch(() => { pending = null; });
    }
    return pending;
}

/** The juz' a verse falls in (1..30). */
export function juzOfVerse(starts: JuzStarts, surah: number, ayah: number): number {
    let juz = 1;
    for (let i = 0; i < starts.length; i++) {
        const [s, a] = starts[i]!;
        if (surah > s || (surah === s && ayah >= a)) juz = i + 1;
        else break;
    }
    return juz;
}

/** First and last surah a juz' touches (a juz' that ends mid-surah shares it). */
function juzSurahSpan(starts: JuzStarts, juz: number): [number, number] {
    const first = starts[juz - 1]![0];
    const next = starts[juz];
    if (!next) return [first, LAST_SURAH];
    const [ns, na] = next;
    return [first, na === 1 ? ns - 1 : ns];
}

/** Whether a surah has any verse inside the juz' selection. */
export function surahInJuz(starts: JuzStarts, surah: number, juz: ReadonlySet<number>): boolean {
    for (const j of juz) {
        if (!starts[j - 1]) continue;
        const [first, last] = juzSurahSpan(starts, j);
        if (surah >= first && surah <= last) return true;
    }
    return false;
}

const VERSE_REF = /^(\d+):(\d+)/;

/** Whether a verse ref (`s:a`, or a range starting there) opens inside the selection. */
export function refInJuz(starts: JuzStarts, ref: string, juz: ReadonlySet<number>): boolean {
    const m = VERSE_REF.exec(ref);
    if (!m) return false;
    return juz.has(juzOfVerse(starts, Number(m[1]), Number(m[2])));
}
