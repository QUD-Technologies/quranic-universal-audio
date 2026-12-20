<script lang="ts">
    /**
     * PickerFilterSheet — the phone reciter picker's one "Filter & sort"
     * bottom sheet. Holds what the desktop picker spreads across its control
     * bar and side rail: the state tabs, the sort, and every facet group.
     * Changes apply live to the list behind it; the footer button closes the
     * sheet and states how many rows remain.
     */
    import type { Axis } from '../../catalog/schema-descriptor';
    import { portal } from '../../actions/portal';
    import { localizeDigits } from '../../i18n/format';
    import { i18n } from '../../i18n/locale.svelte';
    import * as m from '../../paraglide/messages';
    import type { BucketCounts } from '../../types/generated/schemas';
    import type { PublicBucket } from '../../types/public-bucket';
    import PickerFilterRail from './PickerFilterRail.svelte';
    import PickerStateTabs from './PickerStateTabs.svelte';
    import type { PickerSort } from './picker-sort';

    let {
        open,
        activeBucket,
        allowedBuckets,
        totalCount,
        counts,
        sort,
        sortOptions,
        axes,
        activeFilters,
        perFacetCounts,
        resultCount,
        onSelectBucket,
        onSort,
        onToggle,
        onReset,
        onClose,
    }: {
        open: boolean;
        activeBucket: PublicBucket | null;
        allowedBuckets: readonly PublicBucket[];
        totalCount: number;
        counts: Partial<BucketCounts>;
        sort: PickerSort;
        sortOptions: { value: string; label: string }[];
        axes: Axis[];
        activeFilters: Record<string, Set<string>>;
        perFacetCounts: Record<string, Record<string, number>>;
        resultCount: number;
        onSelectBucket: (b: PublicBucket | null) => void;
        onSort: (s: PickerSort) => void;
        onToggle: (detail: { axis: string; tag: string }) => void;
        onReset: () => void;
        onClose: () => void;
    } = $props();

    const t = $derived((i18n.locale, {
        title: m.common_picker_filter_button(),
        reset: m.common_picker_reset(),
        sort: m.common_picker_sort_label(),
        show: localizeDigits(m.common_picker_show_results({ count: String(resultCount) })),
        close: m.common_action_close(),
    }));

    function onKey(e: KeyboardEvent): void {
        if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
        }
    }
</script>

{#if open}
    <div class="pfs-backdrop" role="presentation" use:portal
        onclick={(e) => { if (e.target === e.currentTarget) onClose(); }} onkeydown={onKey}>
        <div class="pfs" role="dialog" aria-modal="true" aria-label={t.title}>
            <header class="pfs-head">
                <span class="pfs-grip" aria-hidden="true"></span>
                <h2 class="pfs-title">{t.title}</h2>
                <button type="button" class="pfs-reset" onclick={onReset}>{t.reset}</button>
            </header>

            <div class="pfs-body">
                <section class="pfs-section pfs-state">
                    <PickerStateTabs {activeBucket} {allowedBuckets} {totalCount} {counts}
                        on:select={(e) => onSelectBucket(e.detail)} />
                </section>

                <section class="pfs-section">
                    <h3 class="pfs-label">{t.sort}</h3>
                    <div class="pfs-sorts" role="radiogroup" aria-label={t.sort}>
                        {#each sortOptions as o (o.value)}
                            <button type="button" class="pfs-sort" role="radio" aria-checked={sort === o.value}
                                onclick={() => onSort(o.value as PickerSort)}>
                                <span class="pfs-radio" aria-hidden="true"></span>{o.label}
                            </button>
                        {/each}
                    </div>
                </section>

                <section class="pfs-section pfs-facets">
                    <PickerFilterRail {axes} {activeFilters} {perFacetCounts} on:toggle={(e) => onToggle(e.detail)} />
                </section>
            </div>

            <footer class="pfs-foot">
                <button type="button" class="pfs-show" onclick={onClose}>{t.show}</button>
            </footer>
        </div>
    </div>
{/if}

<style>
    .pfs-backdrop {
        position: fixed;
        inset: 0;
        z-index: 400;
        display: flex;
        align-items: flex-end;
        background: var(--scrim);
    }
    .pfs {
        display: flex;
        flex-direction: column;
        width: 100%;
        max-height: 88dvh;
        background: var(--panel);
        border-top: 1px solid var(--border-default);
        border-radius: 16px 16px 0 0;
        box-shadow: var(--shadow-pop);
        animation: pfs-up var(--t-slow) var(--ease-out-expo);
    }
    @keyframes pfs-up { from { transform: translateY(24px); opacity: 0; } to { transform: none; opacity: 1; } }
    .pfs-head {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 14px 16px 6px;
    }
    .pfs-grip {
        position: absolute;
        top: 6px;
        left: 50%;
        width: 36px;
        height: 4px;
        margin-left: -18px;
        background: var(--border-strong);
        border-radius: 2px;
    }
    .pfs-title {
        margin: 0;
        font-size: var(--fs-h3);
        font-weight: 500;
        color: var(--text-primary);
    }
    .pfs-reset {
        min-height: 44px;
        padding: 0 8px;
        margin-inline-end: -8px;
        color: var(--accent);
        background: transparent;
        border: none;
        font-size: 0.95rem;
        cursor: pointer;
    }
    .pfs-body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 0 16px;
    }
    .pfs-section {
        padding: 10px 0;
        border-top: 1px solid var(--border-quiet);
    }
    .pfs-label {
        margin: 0 0 4px;
        font-size: var(--fs-meta);
        font-weight: 500;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--text-muted);
    }
    .pfs-sorts {
        display: flex;
        flex-direction: column;
    }
    .pfs-sort {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 44px;
        padding: 0;
        font-size: 0.95rem;
        color: var(--text-secondary);
        background: transparent;
        border: none;
        text-align: start;
        cursor: pointer;
    }
    .pfs-sort[aria-checked='true'] {
        color: var(--text-primary);
    }
    .pfs-radio {
        flex: none;
        width: 18px;
        height: 18px;
        border: 2px solid var(--border-strong);
        border-radius: 50%;
    }
    .pfs-sort[aria-checked='true'] .pfs-radio {
        border-color: var(--accent);
        box-shadow: inset 0 0 0 3px var(--panel), inset 0 0 0 9px var(--accent);
    }
    /* Reuse the desktop state tabs + rail, re-laid for the sheet: wrapping
       pill rows, 36px pills, no rail border/padding. */
    .pfs-state :global(.tabs) {
        padding: 0;
        border: none;
        gap: 6px;
    }
    .pfs-facets :global(.rail) {
        padding: 0;
        border: none;
        overflow: visible;
        gap: var(--s-4);
    }
    /* Options with nothing behind them are noise on a phone: hide, don't dim. */
    .pfs-state :global(.pill.empty),
    .pfs-facets :global(.pill.empty) {
        display: none;
    }
    .pfs-state :global(.pill),
    .pfs-facets :global(.pill) {
        min-height: 36px;
        padding-inline: 12px;
        font-size: 0.9rem;
    }
    .pfs-foot {
        padding: 10px 16px calc(10px + env(safe-area-inset-bottom, 0px));
        border-top: 1px solid var(--border-quiet);
    }
    .pfs-show {
        width: 100%;
        min-height: 48px;
        font-size: 1rem;
        font-weight: 600;
        color: var(--accent-fg);
        background: var(--accent);
        border: none;
        border-radius: var(--r-3);
        cursor: pointer;
    }
</style>
