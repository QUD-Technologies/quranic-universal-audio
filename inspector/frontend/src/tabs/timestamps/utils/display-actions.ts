/**
 * Analysis display toggles shared by the desktop footer cluster
 * (TimestampsFooterAnalysis) and the phone ⋯ sheet (TimestampsPhoneMore).
 */
import { get } from 'svelte/store';

import { dashPort } from '../../../lib/playback/dash-port';
import { LS_KEYS } from '../../../lib/utils/constants';
import { highlightWipe, showLetters, showPhonemes } from '../stores/display';
import { loopTarget } from '../stores/playback';
import { loadedVerse } from '../stores/verse';
import { findWordAt } from './loop-target';

function persist(key: string, v: boolean): void {
    try {
        localStorage.setItem(key, String(v));
    } catch {
        /* storage unavailable — the toggle still applies for this session */
    }
}

export function toggleLetters(): void {
    showLetters.update((v) => {
        persist(LS_KEYS.TS_SHOW_LETTERS, !v);
        return !v;
    });
}

export function togglePhonemes(): void {
    showPhonemes.update((v) => {
        persist(LS_KEYS.TS_SHOW_PHONEMES, !v);
        return !v;
    });
}

/** Continuous karaoke wipe vs the discrete fill (self-persists, see stores/display). */
export function toggleWipe(): void {
    highlightWipe.update((v) => !v);
}

/** Loop the word under the playhead, or stop looping. */
export function toggleLoop(): void {
    if (get(loopTarget)) {
        loopTarget.set(null);
        return;
    }
    const lv = get(loadedVerse);
    if (!lv) return;
    const t = dashPort.currentTimeMs() / 1000 - lv.tsSegOffset;
    const words = lv.data.words;
    const w = findWordAt(t, words, false) ?? words[0];
    if (!w) return;
    loopTarget.set({ kind: 'word', startSec: w.start, endSec: w.end, wordIndex: words.indexOf(w) });
}
