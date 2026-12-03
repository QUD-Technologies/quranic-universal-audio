/**
 * Juz' (ajzāʾ) boundaries — the 30 standard Madani-mushaf divisions, keyed by
 * the verse each juz' opens on (Hafs verse numbering). Identical to the Talqeen
 * Quran data pack's `divisions('juz')` (QUL starts); inlined so the shuffle
 * doesn't load the ~1.7 MB pack just for 30 boundaries.
 *
 * Used to constrain the Timestamps shuffle to a juz' selection. Shard refs of a
 * non-Hafs edition carry that edition's native verse numbering, so a boundary
 * there can sit a verse or two off — fine for a shuffle range.
 */

export const JUZ_COUNT = 30;
const LAST_SURAH = 114;

/** `[surah, ayah]` each juz' starts on, index 0 = juz' 1. */
export const JUZ_STARTS: readonly (readonly [number, number])[] = [
    [1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148],
    [5, 82], [6, 111], [7, 88], [8, 41], [9, 93], [11, 6],
    [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1],
    [25, 21], [27, 56], [29, 46], [33, 31], [36, 28], [39, 32],
    [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
];

/** All juz' numbers, 1..30. */
export const ALL_JUZ: readonly number[] = Array.from({ length: JUZ_COUNT }, (_, i) => i + 1);

/** The juz' a verse falls in (1..30). */
export function juzOfVerse(surah: number, ayah: number): number {
    let juz = 1;
    for (let i = 0; i < JUZ_STARTS.length; i++) {
        const [s, a] = JUZ_STARTS[i]!;
        if (surah > s || (surah === s && ayah >= a)) juz = i + 1;
        else break;
    }
    return juz;
}

/** First and last surah a juz' touches (a juz' that ends mid-surah shares it). */
function juzSurahSpan(juz: number): [number, number] {
    const first = JUZ_STARTS[juz - 1]![0];
    const next = JUZ_STARTS[juz];
    if (!next) return [first, LAST_SURAH];
    const [ns, na] = next;
    return [first, na === 1 ? ns - 1 : ns];
}

/** Whether a surah has any verse inside the juz' selection. */
export function surahInJuz(surah: number, juz: ReadonlySet<number>): boolean {
    for (const j of juz) {
        const [first, last] = juzSurahSpan(j);
        if (surah >= first && surah <= last) return true;
    }
    return false;
}

const VERSE_REF = /^(\d+):(\d+)/;

/** Whether a verse ref (`s:a`, or a range starting there) opens inside the selection. */
export function refInJuz(ref: string, juz: ReadonlySet<number>): boolean {
    const m = VERSE_REF.exec(ref);
    if (!m) return false;
    return juz.has(juzOfVerse(Number(m[1]), Number(m[2])));
}
