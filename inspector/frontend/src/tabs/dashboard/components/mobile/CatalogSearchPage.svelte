<script lang="ts">
    /**
     * CatalogSearchPage — the phone catalog's search, sort and filters on one
     * full-screen page (back arrow · title · Reset). Everything writes the
     * same `dashboardState` the desktop toolbar and rail write, and applies
     * live; "Show results (N)" returns to the list.
     */
    import Modal from '../../../../lib/components/Modal.svelte';
    import PickerFacetStack from '../../../../lib/components/picker/PickerFacetStack.svelte';
    import SortRadios from '../../../../lib/components/picker/SortRadios.svelte';
    import SearchInput from '../../../../lib/components/SearchInput.svelte';
    import type { Axis } from '../../../../lib/catalog/schema-descriptor';
    import { localizeDigits } from '../../../../lib/i18n/format';
    import { i18n } from '../../../../lib/i18n/locale.svelte';
    import * as m from '../../../../lib/paraglide/messages';
    import {
        clearAllFilters,
        type DashboardSort,
        dashboardState,
        setSearch,
        setSort,
        toggleFacet,
    } from '../../stores/dashboard-state';

    let {
        open,
        axes,
        perFacetCounts,
        resultCount,
        onClose,
    }: {
        open: boolean;
        axes: Axis[];
        perFacetCounts: Record<string, Record<string, number>>;
        resultCount: number;
        onClose: () => void;
    } = $props();

    const t = $derived((i18n.locale, {
        title: m.dashboard_phone_search_title(),
        reset: m.common_picker_reset(),
        search: m.dashboard_catalog_search_placeholder(),
        sort: m.common_picker_sort_label(),
        show: localizeDigits(m.common_picker_show_results({ count: String(resultCount) })),
        sorts: [
            { value: 'status', label: m.dashboard_catalog_sort_status() },
            { value: 'recent', label: m.dashboard_catalog_sort_recent() },
            { value: 'alphabetical', label: m.dashboard_catalog_sort_alphabetical() },
            { value: 'combinations', label: m.dashboard_catalog_sort_combinations() },
        ],
    }));
</script>

<Modal {open} backOnPhone title={t.title} on:close={onClose}>
    <div slot="header" class="csp-head">
        <h2 class="csp-title">{t.title}</h2>
        <button type="button" class="csp-reset" onclick={clearAllFilters}>{t.reset}</button>
    </div>

    <div class="csp-body">
        <section class="csp-section csp-search">
            <SearchInput value={$dashboardState.search} placeholder={t.search} ariaLabel={t.search}
                debounceMs={120} on:input={(e) => setSearch(e.detail)} />
        </section>
        <section class="csp-section">
            <SortRadios label={t.sort} value={$dashboardState.sort} options={t.sorts}
                onSelect={(v) => setSort(v as DashboardSort)} />
        </section>
        <section class="csp-section">
            <PickerFacetStack {axes} activeFilters={$dashboardState.activeFilters} {perFacetCounts}
                onToggle={(d) => toggleFacet(d.axis, d.tag)} />
        </section>
    </div>

    <div slot="footer" class="csp-foot">
        <button type="button" class="csp-show" onclick={onClose}>{t.show}</button>
    </div>
</Modal>

<style>
    .csp-head {
        display: flex;
        flex: 1;
        align-items: center;
        justify-content: space-between;
        min-width: 0;
    }
    .csp-title {
        margin: 0;
        font-size: var(--fs-h3);
        font-weight: 500;
        color: var(--text-primary);
    }
    .csp-reset {
        min-height: 44px;
        padding: 0 var(--s-3);
        color: var(--accent);
        background: transparent;
        border: none;
        font-size: 0.95rem;
        cursor: pointer;
    }
    .csp-body {
        padding: 0 var(--s-4) var(--s-4);
    }
    .csp-section {
        padding: var(--s-3) 0;
        border-top: 1px solid var(--border-quiet);
    }
    .csp-section:first-child {
        border-top: none;
    }
    .csp-search :global(input) {
        min-height: 44px;
    }
    .csp-foot {
        flex: 1;
    }
    .csp-show {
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
