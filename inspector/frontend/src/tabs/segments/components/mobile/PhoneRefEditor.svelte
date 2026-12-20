<script lang="ts">
    /**
     * PhoneRefEditor — keyboard-free reference editing for the phone layout.
     *
     * Mounted by SegmentRow in place of the inline ReferenceEditor input when
     * the row is the reference-edit target on a phone. Shows every word of the
     * chosen ayah span (ayah from / to steppers; surah stepper for the rare
     * cross-surah fix) with the segment's original words outlined. Tapping a
     * word grows or shrinks the selection from its nearer edge; dragging an
     * edge word moves that edge. Apply commits through `commitRefEdit` exactly
     * like the desktop input, and "No match" commits the empty ref.
     *
     * The play button loops the segment audio while the editor is open.
     */
    import { onDestroy } from 'svelte';
    import { get } from 'svelte/store';

    import Modal from '../../../../lib/components/Modal.svelte';
    import { i18n } from '../../../../lib/i18n/locale.svelte';
    import * as m from '../../../../lib/paraglide/messages';
    import { quranRefs } from '../../../../lib/refs/quran-refs';
    import type { Segment } from '../../../../lib/types/view-models';
    import { getAdjacentSegments } from '../../stores/chapter';
    import { setPendingOp } from '../../stores/dirty';
    import { clearEdit, pendingChainTargets, pendingWaslConfirm } from '../../stores/edit';
    import { segPort } from '../../stores/playback';
    import {
        _normalizeRef,
        _toArabicNumeral,
        formatRef,
        isSpecialRef,
        parseSegRef,
        verseMarkerPrefix,
        wordLocationsForRef,
    } from '../../utils/data/references';
    import {
        commitRefEdit,
        consumePendingInitialSelection,
        consumePendingInitialValue,
    } from '../../utils/edit/reference';
    import {
        ayahCount,
        dragAnchor,
        dragSelect,
        refForSelection,
        remapSelection,
        selectionForRef,
        tapSelect,
        type WordRange,
        wordsForAyahs,
    } from '../../utils/edit/word-range-select';
    import { onSegPlayClick, startWordTimingPreview, stopWordTimingPreview } from '../../utils/playback/playback';
    import MobileIcon from '../../../../lib/components/mobile/MobileIcon.svelte';
    import Stepper from './Stepper.svelte';

    const SURAH_COUNT = 114;

    let { seg, chapter }: { seg: Segment; chapter: number } = $props();

    // ---- initial state (read once: the editor is remounted per edit) ----
    const vwc = get(quranRefs)?.verse_word_counts;
    const dkWords = get(quranRefs)?.dk_words ?? {};
    const init = initialState();

    let surah = $state(init.surah);
    let fromAyah = $state(init.fromAyah);
    let toAyah = $state(init.toAyah);
    let sel = $state<WordRange | null>(init.sel);
    const words = $derived(wordsForAyahs(vwc, surah, fromAyah, toAyah));
    const original = init.original;

    function initialState(): {
        surah: number; fromAyah: number; toAyah: number; sel: WordRange | null; original: Set<string>;
    } {
        const startRef = _normalizeRef(consumePendingInitialValue() ?? seg.matched_ref, vwc) ?? '';
        consumePendingInitialSelection(); // the desktop input's caret hint; no caret here
        const parsed = isSpecialRef(startRef) ? null : parseSegRef(startRef);
        // A failed / special row has no verse to start from: open on the ayah
        // the previous segment ended in.
        const prev = parseSegRef(getAdjacentSegments(chapter, seg.index).prev?.matched_ref);
        const s0 = parsed?.surah ?? chapter;
        const from = parsed?.ayah_from ?? prev?.ayah_to ?? 1;
        const to = parsed?.ayah_to ?? from;
        return {
            surah: s0,
            fromAyah: from,
            toAyah: to,
            sel: selectionForRef(wordsForAyahs(vwc, s0, from, to), startRef),
            original: new Set(wordLocationsForRef(seg.matched_ref, vwc)),
        };
    }
    const maxAyah = $derived(ayahCount(vwc, surah));
    const nextRef = $derived(refForSelection(words, sel));
    const marker = verseMarkerPrefix();

    let error = $state('');
    let busy = $state(false);
    let settled = false;

    // ---- ayah span ----
    function setSpan(nextFrom: number, nextTo: number): void {
        const before = words;
        fromAyah = nextFrom;
        toAyah = nextTo;
        sel = remapSelection(before, wordsForAyahs(vwc, surah, nextFrom, nextTo), sel);
    }
    function setSurah(next: number): void {
        surah = next;
        fromAyah = 1;
        toAyah = 1;
        sel = null;
    }

    // ---- word tap / drag ----
    let downIndex: number | null = null;
    let anchor = 0;
    let dragged = false;

    function indexAt(x: number, y: number): number | null {
        const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-wi]');
        return el ? Number(el.dataset.wi) : null;
    }
    function onWordDown(e: PointerEvent): void {
        const i = indexAt(e.clientX, e.clientY);
        if (i === null) return;
        downIndex = i;
        anchor = dragAnchor(sel, i);
        dragged = false;
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    function onWordMove(e: PointerEvent): void {
        if (downIndex === null) return;
        const i = indexAt(e.clientX, e.clientY);
        if (i === null || (!dragged && i === downIndex)) return;
        dragged = true;
        sel = dragSelect(anchor, i);
        error = '';
    }
    function onWordUp(): void {
        if (downIndex !== null && !dragged) {
            sel = tapSelect(sel, downIndex);
            error = '';
        }
        downIndex = null;
    }
    function onWordCancel(): void {
        downIndex = null;
    }

    // ---- audio loop ----
    // Own play/pause state: the shared isMainAudioPlaying store ignores
    // pauses while an edit mode is active (it guards trim/split loop
    // seek-backs), so it can't drive this button.
    let looping = $state(false);
    let playing = $state(false);
    function togglePlay(): void {
        if (!looping) {
            looping = true;
            startWordTimingPreview(seg, chapter, seg.time_start, seg.time_end);
            playing = true;
        } else {
            onSegPlayClick();
            playing = !segPort.paused;
        }
    }
    onDestroy(() => {
        if (looping && seg.segment_uid) stopWordTimingPreview(seg.segment_uid);
    });

    // ---- commit / cancel ----
    async function commit(ref: string): Promise<void> {
        if (busy) return;
        busy = true;
        const result = await commitRefEdit(seg, ref);
        busy = false;
        if (result.status === 'invalid') {
            error = m.segments_mobile_ref_invalid();
            return;
        }
        settled = true;
    }
    function cancel(): void {
        if (settled || busy) return;
        settled = true;
        setPendingOp(null);
        // Same teardown as the desktop input: cancelling aborts any split chain.
        pendingChainTargets.set([]);
        pendingWaslConfirm.set(new Set());
        clearEdit();
    }

    const t = $derived((i18n.locale, {
        title: m.segments_mobile_ref_editor_title(),
        surah: m.segments_mobile_ref_surah(),
        from: m.segments_mobile_ref_from_ayah(),
        to: m.segments_mobile_ref_to_ayah(),
        original: m.segments_mobile_ref_original(),
        hint: m.segments_mobile_ref_hint(),
        noMatch: m.segments_mobile_ref_mark_failed(),
        apply: m.segments_mobile_ref_apply(),
        cancel: m.common_action_cancel(),
        play: m.common_action_play(),
        pause: m.common_action_pause(),
    }));
    const arabicNum = (n: number): string => _toArabicNumeral(n);
</script>

<Modal open size="narrow" title={t.title} on:close={cancel}>
    <div class="ref-editor">
        <div class="ref-steppers">
            <Stepper label={t.surah} value={surah} min={1} max={SURAH_COUNT} onChange={setSurah} />
            <Stepper label={t.from} value={fromAyah} min={1} max={toAyah}
                onChange={(n) => setSpan(n, toAyah)} />
            <Stepper label={t.to} value={toAyah} min={fromAyah} max={Math.max(maxAyah, fromAyah)}
                onChange={(n) => setSpan(fromAyah, n)} />
        </div>

        <div class="ref-status">
            <button type="button" class="ref-play" class:is-playing={playing}
                aria-label={playing ? t.pause : t.play}
                onclick={togglePlay}><MobileIcon name={playing ? 'pause' : 'play'} /></button>
            <code class="ref-code">{nextRef ? formatRef(nextRef, vwc) : '—'}</code>
            <span class="ref-legend"><span class="legend-swatch"></span>{t.original}</span>
        </div>

        <!-- Tap / drag surface. Edge words take `touch-action: none` so a drag
             there moves the edge; drags elsewhere still scroll the list. -->
        <div
            class="ref-words"
            dir="rtl"
            role="listbox"
            aria-multiselectable="true"
            aria-label={t.hint}
            tabindex="-1"
            onpointerdown={onWordDown}
            onpointermove={onWordMove}
            onpointerup={onWordUp}
            onpointercancel={onWordCancel}
        >
            {#each words as w, i (w.loc)}
                {@const inSel = !!sel && i >= sel.start && i <= sel.end}
                <span
                    class="ref-word"
                    class:selected={inSel}
                    class:edge={!!sel && (i === sel.start || i === sel.end)}
                    class:orig={original.has(w.loc)}
                    role="option"
                    aria-selected={inSel}
                    data-wi={i}
                >{dkWords[w.loc] ?? w.loc}</span>
                {#if w.word === (vwc?.[`${surah}:${w.ayah}`] ?? 0)}
                    <span class="ref-marker" aria-hidden="true">{marker}{arabicNum(w.ayah)}</span>
                {/if}
            {/each}
        </div>
        <p class="ref-hint">{t.hint}</p>
        {#if error}<p class="ref-error" role="alert">{error}</p>{/if}
    </div>

    <svelte:fragment slot="footer">
        <div class="ref-actions">
            <button type="button" class="btn ref-nomatch" disabled={busy} onclick={() => void commit('')}>
                <MobileIcon name="no-match" size={18} />{t.noMatch}
            </button>
            <button type="button" class="btn ref-cancel" disabled={busy} onclick={cancel}>{t.cancel}</button>
            <button type="button" class="btn ref-apply" disabled={busy || !nextRef} onclick={() => nextRef && void commit(nextRef)}>
                <MobileIcon name="check" size={18} />{t.apply}
            </button>
        </div>
    </svelte:fragment>
</Modal>

<style>
    .ref-editor {
        display: flex;
        flex-direction: column;
        gap: var(--s-3);
        padding: var(--s-3);
    }
    .ref-steppers {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: var(--s-2);
    }
    .ref-status {
        display: flex;
        align-items: center;
        gap: var(--s-2);
        min-width: 0;
    }
    .ref-play {
        display: grid;
        place-items: center;
        width: 44px;
        height: 44px;
        flex: none;
        color: var(--accent);
        background: var(--panel);
        border: 1px solid var(--border-default);
        border-radius: 50%;
        cursor: pointer;
    }
    .ref-play.is-playing {
        color: var(--accent-fg);
        background: var(--accent);
        border-color: var(--accent);
    }
    .ref-code {
        flex: 1;
        min-width: 0;
        font-family: var(--font-mono);
        font-size: var(--fs-meta);
        color: var(--accent);
        overflow-wrap: anywhere;
    }
    .ref-legend {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex: none;
        font-size: var(--fs-meta);
        color: var(--text-muted);
    }
    .legend-swatch {
        width: 14px;
        height: 10px;
        border: 1.5px dashed var(--text-secondary);
        border-radius: 3px;
    }
    .ref-words {
        font-family: var(--font-quran, 'DigitalKhatt', 'Traditional Arabic', serif);
        font-size: 1.6rem;
        line-height: 2.1;
        text-align: right;
        padding: var(--s-2);
        background: var(--canvas-inset);
        border-radius: var(--r-2);
        user-select: none;
        -webkit-user-select: none;
        touch-action: pan-y;
    }
    .ref-word {
        display: inline-block;
        padding: 0 4px;
        margin: 2px 1px;
        border: 1.5px solid transparent;
        border-radius: 6px;
        color: var(--text-secondary);
        cursor: pointer;
    }
    .ref-word.orig {
        border-color: var(--text-muted);
        border-style: dashed;
    }
    .ref-word.selected {
        color: var(--accent-fg);
        background: var(--accent);
    }
    .ref-word.edge {
        touch-action: none;
        box-shadow: 0 0 0 2px var(--accent);
    }
    .ref-marker {
        display: inline-block;
        margin: 0 2px;
        color: var(--text-muted);
    }
    .ref-hint {
        margin: 0;
        font-size: var(--fs-meta);
        color: var(--text-muted);
    }
    .ref-error {
        margin: 0;
        font-size: var(--fs-meta);
        color: var(--bad-fg);
    }
    /* "No match" on its own row, Cancel | Apply under it: fits the longest
       (Kurdish) labels at 360px without clipping. */
    .ref-actions {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: var(--s-2);
        width: 100%;
    }
    .ref-actions .ref-nomatch {
        grid-column: 1 / -1;
    }
    .ref-actions .btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-height: 44px;
        margin: 0;
        font-size: 0.95rem;
    }
    .ref-nomatch,
    .ref-cancel {
        color: var(--text-secondary);
        background: var(--panel-2);
        border: 1px solid var(--border-default);
    }
    .ref-nomatch {
        color: var(--bad-fg);
        border-color: var(--bad-fg);
        background: transparent;
    }
    .ref-apply {
        color: var(--accent-fg);
        background: var(--accent);
        border-color: var(--accent);
        font-weight: 600;
    }
    .ref-apply:disabled {
        opacity: 0.5;
    }
</style>
