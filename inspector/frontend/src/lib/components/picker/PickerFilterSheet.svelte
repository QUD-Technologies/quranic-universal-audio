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
    import PickerFacetStack from './PickerFacetStack.svelte';
    import PickerStateTabs from './PickerStateTabs.svelte';
    import type { PickerSort } from './picker-sort';
    import SortRadios from './SortRadios.svelte';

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
                    <SortRadios label={t.sort} value={sort} options={sortOptions}
                        onSelect={(v) => onSort(v as PickerSort)} />
                </section>

                <section class="pfs-section">
                    <PickerFacetStack {axes} {activeFilters} {perFacetCounts} {onToggle} />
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
    /* The desktop state tabs, re-laid like the facet pills below them:
       wrapping rows, 36px pills, zero-count tabs hidden. */
    .pfs-state :global(.tabs) {
        padding: 0;
        border: none;
        gap: 6px;
    }
    .pfs-state :global(.pill.empty) {
        display: none;
    }
    .pfs-state :global(.pill) {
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
