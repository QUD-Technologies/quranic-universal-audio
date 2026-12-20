<script lang="ts">
    /**
     * Timestamps footer — left cluster (BottomPlayer `meta` slot when the
     * Timestamps tab is active). A tri-state shuffle cycle button sits beside
     * the published-only reciter picker chip (no state pill); the picker
     * drop-up lists the other TS-capable reciters. The juz' picker after the
     * shuffle button limits where random jumps land.
     *
     * The analysis cluster (loop / letters / phonemes / translations / help)
     * lives in the player CENTER — see TimestampsFooterAnalysis. For a Hafs
     * recitation the open drop-up carries the readings side panel
     * (ReadingProfile) at its side, at the drop-up's height. The
     * bookmark + panel buttons live on the now-reciting filmstrip.
     *
     * `phone` renders the picker trigger alone (names only, filling the
     * player's first row); shuffle moves to TimestampsPhoneActions. Its picker
     * is a full-screen page (back arrow, search + riwayah filter button, one
     * column of stacked names); the riwayah chips move to a bottom sheet and
     * Readings to the ⋯ sheet.
     */
    import { onMount, tick } from 'svelte';

    import { clickOutside } from '../../../lib/actions/click-outside';
    import MobileIcon from '../../../lib/components/mobile/MobileIcon.svelte';
    import PhoneReciterIdentity from '../../../lib/components/mobile/PhoneReciterIdentity.svelte';
    import PhoneSheet from '../../../lib/components/mobile/PhoneSheet.svelte';
    import Modal from '../../../lib/components/Modal.svelte';
    import ReciterChip from '../../../lib/components/ReciterChip.svelte';
    import SearchInput from '../../../lib/components/SearchInput.svelte';
    import { localizeDigits } from '../../../lib/i18n/format';
    import { i18n } from '../../../lib/i18n/locale.svelte';
    import * as m from '../../../lib/paraglide/messages';
    import { isHafs } from '../../../lib/riwayat';
    import { playerContext } from '../../../lib/stores/player-context';
    import { playerFit, playerIdentityWidths } from '../../../lib/stores/player-fit';
    import { hasFinePointer } from '../../../lib/stores/viewport';
    import { LS_KEYS } from '../../../lib/utils/constants';
    import { combinationCompact, vocabLabel } from '../../../lib/utils/delivery-label';
    import { filterByFields } from '../../../lib/utils/fuzzy-match';
    import { catalogData } from '../../dashboard/stores/catalog-data';
    import { loadManifest } from '../services/ts_client';
    import {
        findTsEntryBySlug,
        resolveTsDeliveries,
        type TsPublishedEntry,
    } from '../services/ts-published';
    import { mushafActive } from '../stores/mushaf';
    import { shuffleMode, tapShuffle } from '../stores/shuffle';
    import JuzPicker from './JuzPicker.svelte';
    import ReadingProfile from './ReadingProfile.svelte';

    // Tri-state shuffle: 0 off · 1 ayah (same reciter) · 2 both (random
    // reciter + ayah). Off/ayah share the single-reciter glyph (ayah just
    // highlights it); both swaps to the random-reciter glyph.
    const SHUFFLE_LABEL = $derived(
        (i18n.locale,
        [
            m.ts_footer_shuffle_off_label(),
            m.ts_footer_shuffle_ayah_label(),
            m.ts_footer_shuffle_both_label(),
        ]),
    );

    let { phone = false }: { phone?: boolean } = $props();

    let manifestSlugs = $state(new Set<string>());
    let pickerOpen = $state(false);
    let juzOpen = $state(false);
    let pickerSearch = $state('');
    /** Selected riwayah slug, or '' for "All". */
    let pickerRiwayah = $state('');
    let filterOpen = $state(false);
    let searchInputEl: SearchInput | null = $state(null);

    onMount(() => {
        void loadManifest()
            .then((m) => { manifestSlugs = new Set(Object.keys(m.reciters ?? {})); })
            .catch(() => {});
    });

    const entries = $derived(resolveTsDeliveries($catalogData.reciters, manifestSlugs));

    // Riwayah chips are built from the entries actually on offer — one chip per
    // riwayah present, carrying its count, most-populated first. Only shown when
    // there is more than one riwayah to choose between.
    const riwayahChips = $derived.by(() => {
        (void i18n.locale);
        const counts = new Map<string, number>();
        for (const e of entries) {
            const r = e.delivery.riwayah;
            if (r) counts.set(r, (counts.get(r) ?? 0) + 1);
        }
        return [...counts]
            .map(([slug, count]) => ({ slug, count, label: vocabLabel('riwayah', slug) }))
            .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    });

    // A chip that disappears (catalog reload, manifest change) must not leave a
    // filter pinned to a riwayah with no entries behind it.
    $effect(() => {
        if (pickerRiwayah && !riwayahChips.some((c) => c.slug === pickerRiwayah)) pickerRiwayah = '';
    });

    const riwayahEntries = $derived(
        pickerRiwayah ? entries.filter((e) => e.delivery.riwayah === pickerRiwayah) : entries,
    );
    const filteredEntries = $derived(
        filterByFields(riwayahEntries, pickerSearch, (e) => [e.reciter.name, e.reciter.name_ar]),
    );
    const curSlug = $derived($playerContext.delivery?.slug ?? '');
    const curEntry = $derived(findTsEntryBySlug($catalogData.reciters, manifestSlugs, curSlug));
    // The phone identity's riwayah / style corner (dropped when the name needs the room).
    const curRiwayah = $derived(curEntry ? (i18n.locale, vocabLabel('riwayah', curEntry.delivery.riwayah)) : '');
    const curStyle = $derived(curEntry ? (i18n.locale, vocabLabel('style', curEntry.delivery.style)) : '');
    const hasMany = $derived(entries.length > 1);
    const showReadings = $derived(!!curEntry && isHafs(curEntry.delivery.riwayah));

    function closePicker(): void {
        pickerOpen = false;
        pickerSearch = '';
        pickerRiwayah = '';
    }

    async function togglePicker(): Promise<void> {
        if (!hasMany) return;
        if (pickerOpen) {
            closePicker();
            return;
        }
        juzOpen = false;
        pickerOpen = true;
        pickerSearch = '';
        pickerRiwayah = '';
        await tick();
        // Never pop a phone keyboard over the list unasked.
        if ($hasFinePointer) searchInputEl?.focus();
    }

    function pick(e: TsPublishedEntry): void {
        closePicker();
        if (e.delivery.slug === curSlug) return;
        try { localStorage.setItem(LS_KEYS.TS_RECITER, e.delivery.slug); } catch { /* ignore */ }
        playerContext.update((s) => ({
            ...s,
            reciter: e.reciter,
            delivery: e.delivery,
            surahNum: s.surahNum ?? 1,
            positionMs: 0,
            isPlaying: true,
        }));
    }

    function toggleJuz(): void {
        if (!juzOpen) closePicker();
        juzOpen = !juzOpen;
    }

</script>

<div class="tfl" class:phone>
    <!-- Reciter picker (published only, no state pill) -->
    <!-- The phone picker is a portaled modal: clicks in it are not "outside". -->
    <div class="picker-wrap" use:clickOutside={() => { if (!phone) closePicker(); }}>
        <button
            type="button" class="picker-trigger" class:interactive={hasMany}
            onclick={togglePicker}
            disabled={!hasMany && !curEntry}
            aria-haspopup={hasMany ? 'listbox' : undefined}
            aria-expanded={hasMany ? pickerOpen : undefined}
        >
            {#if curEntry && phone}
                <PhoneReciterIdentity
                    nameEn={curEntry.reciter.name}
                    nameAr={curEntry.reciter.name_ar}
                    riwayah={curRiwayah}
                    style={curStyle}
                    switchable={hasMany}
                    showTags={$playerFit.showTags}
                    oneName={$playerFit.oneName}
                    onMeasure={(w) => playerIdentityWidths.set(w)}
                />
            {:else if curEntry}
                <ReciterChip
                    name={curEntry.reciter.name}
                    nameAr={curEntry.reciter.name_ar}
                    country={curEntry.reciter.country}
                    subline={combinationCompact(curEntry.delivery)}
                    bucket={null}
                    switchable={hasMany}
                />
            {:else}
                <span class="muted">{m.ts_footer_picker_empty()}</span>
            {/if}
        </button>

        {#if pickerOpen && hasMany && !phone}
            <div class="dropup-shell" class:with-readings={showReadings}>
            <div class="dropup" role="listbox" aria-label={m.ts_footer_picker_listbox_aria_label()}>
                <div class="dropup-search">
                    <SearchInput
                        bind:this={searchInputEl}
                        value={pickerSearch}
                        placeholder={m.ts_footer_picker_search_placeholder()}
                        count={filteredEntries.length}
                        total={riwayahEntries.length}
                        ariaLabel={m.ts_footer_picker_search_aria_label()}
                        on:input={(e) => { pickerSearch = e.detail; }}
                    />
                </div>
                {#if riwayahChips.length > 1}
                    <div class="chips" role="group" aria-label={m.ts_footer_picker_riwayah_aria_label()}>
                        <button
                            type="button" class="chip" class:on={!pickerRiwayah}
                            aria-pressed={!pickerRiwayah}
                            onclick={() => { pickerRiwayah = ''; }}
                        >
                            {m.ts_footer_picker_riwayah_all()}
                            <span class="chip-n">{entries.length}</span>
                        </button>
                        {#each riwayahChips as c (c.slug)}
                            <button
                                type="button" class="chip" class:on={pickerRiwayah === c.slug}
                                aria-pressed={pickerRiwayah === c.slug}
                                onclick={() => { pickerRiwayah = pickerRiwayah === c.slug ? '' : c.slug; }}
                            >
                                {c.label}
                                <span class="chip-n">{localizeDigits(c.count, i18n.locale)}</span>
                            </button>
                        {/each}
                    </div>
                {/if}
                <div class="dropup-list">
                    {#each filteredEntries as e (e.delivery.slug)}
                        <button
                            type="button" class="opt" class:active={e.delivery.slug === curSlug}
                            role="option" aria-selected={e.delivery.slug === curSlug}
                            onclick={() => pick(e)}
                        >
                            <ReciterChip
                                name={e.reciter.name}
                                nameAr={e.reciter.name_ar}
                                country={e.reciter.country}
                                subline={combinationCompact(e.delivery)}
                                bucket={null}
                                variant="compact"
                            />
                        </button>
                    {:else}
                        <p class="empty">{m.ts_footer_picker_no_results()}</p>
                    {/each}
                </div>
            </div>
            {#if showReadings && curEntry}
                <ReadingProfile slug={curEntry.delivery.slug} onjump={closePicker} />
            {/if}
            </div>
        {/if}
    </div>

    {#if phone}
        <Modal open={pickerOpen && hasMany} title={m.ts_footer_picker_listbox_aria_label()} backOnPhone on:close={closePicker}>
            <div class="ph-picker">
                <div class="ph-top">
                    <div class="ph-search">
                        <SearchInput
                            bind:this={searchInputEl}
                            value={pickerSearch}
                            placeholder={m.ts_footer_picker_search_placeholder()}
                            count={filteredEntries.length}
                            total={riwayahEntries.length}
                            ariaLabel={m.ts_footer_picker_search_aria_label()}
                            on:input={(e) => { pickerSearch = e.detail; }}
                        />
                    </div>
                    {#if riwayahChips.length > 1}
                        <button
                            type="button" class="ph-filter" class:on={!!pickerRiwayah}
                            aria-label={m.ts_footer_picker_riwayah_aria_label()}
                            title={m.ts_footer_picker_riwayah_aria_label()}
                            onclick={() => (filterOpen = true)}
                        >
                            <MobileIcon name="filter" />
                            {#if pickerRiwayah}<span class="ph-badge">{localizeDigits(1, i18n.locale)}</span>{/if}
                        </button>
                    {/if}
                </div>
                <div class="ph-list" role="listbox" aria-label={m.ts_footer_picker_listbox_aria_label()}>
                    {#each filteredEntries as e (e.delivery.slug)}
                        <button
                            type="button" class="opt ph-opt" class:active={e.delivery.slug === curSlug}
                            role="option" aria-selected={e.delivery.slug === curSlug}
                            onclick={() => pick(e)}
                        >
                            <ReciterChip
                                name={e.reciter.name}
                                nameAr={e.reciter.name_ar}
                                subline={combinationCompact(e.delivery)}
                                bucket={null}
                                stacked
                                wrap
                            />
                        </button>
                    {:else}
                        <p class="empty">{m.ts_footer_picker_no_results()}</p>
                    {/each}
                </div>
            </div>
        </Modal>
        <PhoneSheet open={filterOpen} title={m.ts_footer_picker_riwayah_aria_label()} onClose={() => (filterOpen = false)}>
            <section class="sheet-section">
                {#each [{ slug: '', label: m.ts_footer_picker_riwayah_all(), count: entries.length }, ...riwayahChips] as c (c.slug)}
                    <button
                        type="button" class="sheet-row" role="radio" aria-checked={pickerRiwayah === c.slug}
                        class:on={pickerRiwayah === c.slug}
                        onclick={() => { pickerRiwayah = c.slug; filterOpen = false; }}
                    >
                        <span class="row-label">{c.label}</span>
                        <span class="chip-n">{localizeDigits(c.count, i18n.locale)}</span>
                    </button>
                {/each}
            </section>
        </PhoneSheet>
    {/if}

    <!-- Tri-state shuffle cycle (double-height, right of the picker). The
         Mushaf view reads on in order, so shuffle is off there. -->
    {#if !$mushafActive && !phone}
    <button
        type="button" class="shuffle-btn" class:on={$shuffleMode !== 0}
        aria-label={SHUFFLE_LABEL[$shuffleMode]} title={SHUFFLE_LABEL[$shuffleMode]}
        onclick={tapShuffle}
    ><span class="shuffle-imgs">
            <!-- Both glyphs render once (decoded at mount); the cycle only flips
                 which is visible via CSS — no src swap, so no per-toggle decode. -->
            <img
                class="shuffle-img" class:active={$shuffleMode !== 2}
                src="/icons/reciter.svg" alt="" aria-hidden="true"
            />
            <img
                class="shuffle-img" class:active={$shuffleMode === 2}
                src="/icons/reciter_random.svg" alt="" aria-hidden="true"
            />
        </span></button>
    <JuzPicker open={juzOpen} ontoggle={toggleJuz} onclose={() => { juzOpen = false; }} />
    {/if}
</div>

<style>
    .tfl {
        display: inline-flex;
        align-items: stretch;
        gap: var(--s-2);
        min-width: 0;
    }
    /* Double-height shuffle button — matches the picker chip's height. */
    .shuffle-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: 0 0 auto;
        width: 34px;
        align-self: stretch;
        color: var(--text-muted);
        background: var(--panel-2);
        border: 1px solid var(--border-quiet);
        border-radius: var(--r-2);
        cursor: pointer;
        transition: color var(--t-fast), background var(--t-fast), border-color var(--t-fast);
    }
    .shuffle-btn:hover { color: var(--text-primary); border-color: var(--border-strong); background: var(--panel); }
    .shuffle-btn.on { color: var(--accent); background: var(--accent-tint); border-color: var(--accent); }
    /* Wrapper carries the emphasis opacity (off/hover/on); each glyph toggles
       its own opacity instantly so the swap never re-decodes or re-fetches. */
    .shuffle-imgs {
        position: relative;
        width: 18px;
        height: 18px;
        opacity: 0.6;
        transition: opacity var(--t-fast);
    }
    .shuffle-btn:hover .shuffle-imgs { opacity: 0.9; }
    .shuffle-btn.on .shuffle-imgs { opacity: 1; }
    .shuffle-img {
        position: absolute;
        inset: 0;
        width: 18px;
        height: 18px;
        opacity: 0;
    }
    .shuffle-img.active { opacity: 1; }
    /* The reciter glyphs are white monochrome SVGs (built for the dark button).
       On light the button surface is near-white, so invert them to a dark mark
       — the button chrome still carries the muted/accent state via `color`. */
    :global(html[data-theme='light']) .shuffle-img { filter: invert(1); }

    .picker-wrap { position: relative; min-width: 0; }
    .picker-trigger {
        display: inline-flex;
        align-items: center;
        max-width: 100%;
        min-width: 0;
        padding: 4px var(--s-2) 4px 4px;
        background: var(--panel-2);
        border: 1px solid var(--border-quiet);
        border-radius: 999px;
        color: inherit;
        cursor: default;
        font: inherit;
        text-align: start;
    }
    .picker-trigger.interactive { cursor: pointer; }
    .picker-trigger.interactive:hover { border-color: var(--border-strong); background: var(--panel); }
    .picker-trigger:disabled { opacity: 0.7; }
    .muted { color: var(--text-muted); padding-inline: var(--s-2); font-size: var(--fs-meta); }

    /* The drop-up and, for a Hafs recitation, the readings panel beside it at the
       same height. A fixed height keeps the panel still while the list filters. */
    .dropup-shell {
        position: absolute;
        bottom: calc(100% + var(--s-2));
        inset-inline-start: 0;
        z-index: 50;
        display: flex;
        align-items: stretch;
        gap: var(--s-2);
        max-height: min(720px, 80vh);
    }
    .dropup-shell.with-readings { height: min(600px, 74vh); }
    .dropup {
        min-width: 320px;
        max-width: 480px;
        overflow: hidden;
        background: var(--panel);
        border: 1px solid var(--border-default);
        border-radius: var(--r-3);
        box-shadow: 0 16px 48px oklch(0 0 0 / 0.45);
        padding: var(--s-2);
        display: flex;
        flex-direction: column;
        gap: var(--s-2);
    }
    @media (max-width: 760px) {
        .dropup-shell {
            position: fixed;
            inset-inline: var(--s-4);
            bottom: calc(var(--player-h, 72px) + var(--s-6));
            flex-direction: column;
        }
        .dropup-shell.with-readings { height: min(720px, 76vh); }
        .dropup { min-width: 0; max-width: none; flex: 1 1 50%; min-height: 0; }
    }
    .dropup-search {
        flex: 0 0 auto;
        position: sticky;
        top: 0;
        z-index: 1;
    }
    /* Riwayah filter chips — one row under the search, wrapping. */
    .chips {
        flex: 0 0 auto;
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        padding-bottom: var(--s-1);
        border-bottom: 1px solid var(--border-quiet);
    }
    .chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 9px;
        background: var(--panel-2);
        border: 1px solid var(--border-quiet);
        border-radius: 999px;
        color: var(--text-muted);
        cursor: pointer;
        font: inherit;
        font-size: var(--fs-meta);
        line-height: 1.4;
        white-space: nowrap;
        transition: color var(--t-fast), background var(--t-fast), border-color var(--t-fast);
    }
    .chip:hover { color: var(--text-primary); border-color: var(--border-strong); background: var(--panel); }
    .chip.on { color: var(--accent); background: var(--accent-tint); border-color: var(--accent); }
    .chip-n {
        color: var(--text-faint);
        font-variant-numeric: tabular-nums;
    }
    .chip.on .chip-n { color: inherit; opacity: 0.75; }

    .dropup-list {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .empty {
        margin: 0;
        padding: var(--s-3) var(--s-2);
        color: var(--text-faint);
        font-size: var(--fs-meta);
        font-style: italic;
        text-align: center;
    }
    .opt {
        display: flex;
        align-items: center;
        padding: 6px var(--s-2);
        background: transparent;
        border: 0;
        border-radius: var(--r-2);
        cursor: pointer;
        text-align: start;
        font: inherit;
        color: var(--text-primary);
        transition: background var(--t-fast);
    }
    .opt:hover { background: var(--accent-tint-soft); }
    .opt.active { background: var(--accent-tint); }

    /* Phone: the trigger fills the player's identity cell at row height. */
    .tfl.phone { flex: 1 1 auto; display: flex; }
    .tfl.phone .picker-wrap { flex: 1 1 auto; display: flex; }
    .tfl.phone .picker-trigger {
        flex: 1 1 auto;
        min-height: 40px;
        padding: 2px 10px;
        border-radius: var(--r-2);
    }
    .tfl.phone .picker-trigger:disabled { opacity: 1; }
    .tfl.phone .muted { padding-inline: 0; overflow-wrap: anywhere; }

    /* Phone picker page: search + filter on one 40px row, then the list. */
    .ph-picker { display: flex; flex-direction: column; gap: var(--s-2); min-height: 0; padding: var(--s-2) var(--s-3); }
    .ph-top { display: flex; align-items: stretch; gap: var(--s-2); }
    .ph-search { flex: 1 1 auto; min-width: 0; }
    .ph-search :global(.search-input) { height: 40px; }
    .ph-search :global(input) { font-size: 16px; }
    .ph-filter {
        position: relative;
        flex: 0 0 40px;
        display: grid;
        place-items: center;
        padding: 0;
        color: var(--text-secondary);
        background: var(--panel-2);
        border: 1px solid var(--border-default);
        border-radius: var(--r-2);
        cursor: pointer;
    }
    .ph-filter.on { color: var(--accent); border-color: var(--accent); }
    .ph-badge {
        position: absolute;
        top: -6px;
        inset-inline-end: -6px;
        min-width: 18px;
        height: 18px;
        font-size: 11px;
        font-weight: 600;
        line-height: 18px;
        color: var(--accent-fg);
        background: var(--accent);
        border-radius: 9px;
    }
    .ph-list { display: flex; flex-direction: column; gap: 2px; }
    .ph-opt { min-height: 48px; }
</style>
