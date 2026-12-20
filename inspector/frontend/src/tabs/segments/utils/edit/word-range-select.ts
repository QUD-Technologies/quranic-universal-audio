/**
 * Word-range selection for the phone reference editor.
 *
 * The editor lays out every word of a span of ayahs; the reference is one
 * contiguous run of those words. Selection is two inclusive indices into
 * that flat list. Taps grow or shrink the run from its nearer edge; a drag
 * sets it to the span between a fixed end and the finger.
 */

type VerseWordCounts = Record<string, number>;

export interface RangeWord {
    /** `surah:ayah:word` */
    loc: string;
    ayah: number;
    word: number;
}

/** Inclusive indices into the word list; `start <= end`. */
export interface WordRange {
    start: number;
    end: number;
}

/** Number of ayahs in `surah` according to the verse-word-count table. */
export function ayahCount(vwc: VerseWordCounts | undefined, surah: number): number {
    if (!vwc) return 0;
    let n = 0;
    while (vwc[`${surah}:${n + 1}`]) n++;
    return n;
}

/** Every word of ayahs `fromAyah..toAyah` of `surah`, in reading order. */
export function wordsForAyahs(
    vwc: VerseWordCounts | undefined,
    surah: number,
    fromAyah: number,
    toAyah: number,
): RangeWord[] {
    const out: RangeWord[] = [];
    for (let ayah = fromAyah; ayah <= toAyah; ayah++) {
        const count = vwc?.[`${surah}:${ayah}`] ?? 0;
        for (let word = 1; word <= count; word++) {
            out.push({ loc: `${surah}:${ayah}:${word}`, ayah, word });
        }
    }
    return out;
}

/** Tap word `i`: outside the run extends it to `i`; inside, the nearer edge
 *  moves to `i`, and tapping an edge word drops it. A single-word run stays. */
export function tapSelect(sel: WordRange | null, i: number): WordRange {
    if (!sel) return { start: i, end: i };
    if (i < sel.start) return { start: i, end: sel.end };
    if (i > sel.end) return { start: sel.start, end: i };
    if (sel.start === sel.end) return sel;
    if (i === sel.start) return { start: i + 1, end: sel.end };
    if (i === sel.end) return { start: sel.start, end: i - 1 };
    return i - sel.start <= sel.end - i
        ? { start: i, end: sel.end }
        : { start: sel.start, end: i };
}

/** The end a drag starting on word `i` keeps fixed: grabbing an edge word
 *  moves that edge; starting anywhere else draws a new run from `i`. */
export function dragAnchor(sel: WordRange | null, i: number): number {
    if (sel && sel.start !== sel.end) {
        if (i === sel.start) return sel.end;
        if (i === sel.end) return sel.start;
    }
    return i;
}

/** Run between the fixed anchor and the word under the finger. */
export function dragSelect(anchor: number, i: number): WordRange {
    return { start: Math.min(anchor, i), end: Math.max(anchor, i) };
}

function compareLoc(a: RangeWord, b: RangeWord): number {
    return a.ayah - b.ayah || a.word - b.word;
}

/** Carry a selection across a change of the visible ayah span, clamping any
 *  edge that fell outside the new list to its nearest end. */
export function remapSelection(
    oldWords: RangeWord[],
    newWords: RangeWord[],
    sel: WordRange | null,
): WordRange | null {
    if (!sel || newWords.length === 0) return null;
    const first = newWords[0]!;
    const last = newWords[newWords.length - 1]!;
    const place = (w: RangeWord | undefined): number => {
        if (!w) return 0;
        if (compareLoc(w, first) < 0) return 0;
        if (compareLoc(w, last) > 0) return newWords.length - 1;
        const idx = newWords.findIndex((n) => n.loc === w.loc);
        return idx >= 0 ? idx : 0;
    };
    const start = place(oldWords[sel.start]);
    const end = place(oldWords[sel.end]);
    return { start: Math.min(start, end), end: Math.max(start, end) };
}

/** Canonical `s:a:w-s:a:w` ref for a selection, or null when empty. */
export function refForSelection(words: RangeWord[], sel: WordRange | null): string | null {
    if (!sel) return null;
    const a = words[sel.start];
    const b = words[sel.end];
    return a && b ? `${a.loc}-${b.loc}` : null;
}

/** Selection covering `ref` within `words`, or null if any end is missing. */
export function selectionForRef(words: RangeWord[], ref: string | null | undefined): WordRange | null {
    if (!ref) return null;
    const [from, to] = ref.split('-');
    const start = words.findIndex((w) => w.loc === from);
    const end = words.findIndex((w) => w.loc === to);
    return start >= 0 && end >= start ? { start, end } : null;
}
