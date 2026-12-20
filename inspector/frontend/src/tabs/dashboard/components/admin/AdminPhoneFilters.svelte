<script lang="ts" module>
    export interface AdminFacetGroup {
        key: string;
        label: string;
        /** `[value, count]` pairs, as the desktop chip rows render them. */
        values: Array<[string, number]>;
        /** Single-select facets name their one active value… */
        active?: string | null;
        /** …multi-select facets answer per value instead. */
        isActive?: (_value: string) => boolean;
        /** Display label for a value (defaults to the value itself). */
        labelOf?: (_value: string) => string;
        onToggle: (_value: string) => void;
    }
</script>

<script lang="ts">
    /**
     * AdminPhoneFilters — the phone filter row for an admin list (Reviews,
     * Releases): a 44px search field beside a filter icon whose badge counts
     * active facets. The icon opens a full-screen page with every facet as
     * 40px chips and the sort as radio rows. Writes the same store setters the
     * desktop filter bar writes. (Admin chrome is English-only for now.)
     */
    import Modal from '../../../../lib/components/Modal.svelte';
    import PhoneIcon from '../../../../lib/components/mobile/PhoneIcon.svelte';
    import SortRadios from '../../../../lib/components/picker/SortRadios.svelte';

    let {
        q,
        onQ,
        placeholder,
        groups,
        sortValue,
        sortOptions,
        onSort,
        onClear,
    }: {
        q: string;
        onQ: (_q: string) => void;
        placeholder: string;
        groups: AdminFacetGroup[];
        sortValue?: string;
        /** Omit when the list has no sort choice. */
        sortOptions?: Array<{ value: string; label: string }>;
        onSort?: (_value: string) => void;
        onClear: () => void;
    } = $props();

    let open = $state(false);
    function isOn(g: AdminFacetGroup, v: string): boolean {
        return g.isActive ? g.isActive(v) : g.active === v;
    }
    const activeCount = $derived(
        groups.filter((g) => (g.isActive ? g.values.some(([v]) => g.isActive!(v)) : g.active != null)).length,
    );
</script>

<div class="apf">
    <label class="apf-search">
        <PhoneIcon name="search" size={18} />
        <input type="search" {placeholder} aria-label={placeholder} value={q}
            oninput={(e) => onQ(e.currentTarget.value)} />
    </label>
    <button type="button" class="apf-btn" aria-label="Filters and sort" title="Filters and sort" onclick={() => (open = true)}>
        <PhoneIcon name="adjust" size={22} />
        {#if activeCount > 0}<span class="apf-badge" aria-hidden="true">{activeCount}</span>{/if}
    </button>
</div>

<Modal {open} backOnPhone elevated title="Filters" on:close={() => (open = false)}>
    <div slot="header" class="apf-head">
        <h2 class="apf-title">Filters</h2>
        <button type="button" class="apf-reset" onclick={onClear}>Reset</button>
    </div>
    <div class="apf-body">
        {#each groups as g (g.key)}
            {#if g.values.length > 0}
                <section class="apf-group">
                    <h3>{g.label}</h3>
                    <div class="apf-chips">
                        {#each g.values as [val, count] (val)}
                            <button type="button" class="apf-chip" class:on={isOn(g, val)}
                                aria-pressed={isOn(g, val)} onclick={() => g.onToggle(val)}>
                                {g.labelOf ? g.labelOf(val) : val}<span class="apf-count">{count}</span>
                            </button>
                        {/each}
                    </div>
                </section>
            {/if}
        {/each}
        {#if sortOptions && onSort}
            <section class="apf-group">
                <SortRadios label="Sort" value={sortValue ?? ''} options={sortOptions} onSelect={onSort} />
            </section>
        {/if}
    </div>
    <div slot="footer" class="apf-foot">
        <button type="button" class="apf-show" onclick={() => (open = false)}>Show results</button>
    </div>
</Modal>

<style>
    .apf {
        display: flex;
        align-items: center;
        gap: var(--s-2);
    }
    .apf-search {
        display: flex;
        flex: 1;
        align-items: center;
        gap: var(--s-2);
        min-width: 0;
        height: 44px;
        box-sizing: border-box;
        padding: 0 var(--s-3);
        color: var(--text-muted);
        background: var(--panel-2);
        border: 1px solid var(--border-quiet);
        border-radius: var(--r-2);
    }
    .apf-search:focus-within {
        border-color: var(--accent-tint);
    }
    .apf-search input {
        flex: 1;
        min-width: 0;
        color: var(--text-primary);
        background: transparent;
        border: 0;
        outline: 0;
        font: inherit;
    }
    .apf-btn {
        position: relative;
        display: grid;
        place-items: center;
        flex: none;
        width: 44px;
        height: 44px;
        padding: 0;
        color: var(--text-secondary);
        background: var(--panel-2);
        border: 1px solid var(--border-quiet);
        border-radius: var(--r-2);
        cursor: pointer;
    }
    .apf-badge {
        position: absolute;
        top: 3px;
        inset-inline-end: 3px;
        min-width: 16px;
        height: 16px;
        padding: 0 4px;
        border-radius: 8px;
        font: 600 10px/16px var(--font-mono);
        text-align: center;
        color: var(--accent-fg);
        background: var(--accent);
    }
    .apf-head {
        display: flex;
        flex: 1;
        align-items: center;
        justify-content: space-between;
        min-width: 0;
    }
    .apf-title {
        margin: 0;
        font-size: var(--fs-h3);
        font-weight: 500;
        color: var(--text-primary);
    }
    .apf-reset {
        min-height: 44px;
        padding: 0 var(--s-3);
        font-size: 0.95rem;
        color: var(--accent);
        background: transparent;
        border: none;
        cursor: pointer;
    }
    .apf-body {
        padding: 0 var(--s-4) var(--s-4);
    }
    .apf-group {
        padding: var(--s-3) 0;
        border-top: 1px solid var(--border-quiet);
    }
    .apf-group:first-child {
        border-top: none;
    }
    .apf-group h3 {
        margin: 0 0 var(--s-2);
        font-size: var(--fs-meta);
        font-weight: 500;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--text-muted);
    }
    .apf-chips {
        display: flex;
        flex-wrap: wrap;
        gap: var(--s-2);
    }
    .apf-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 40px;
        padding: 0 var(--s-3);
        font-family: var(--font-mono);
        font-size: var(--fs-meta);
        color: var(--text-secondary);
        background: transparent;
        border: 1px solid var(--border-default);
        border-radius: 999px;
        cursor: pointer;
    }
    .apf-chip.on {
        color: var(--accent);
        background: var(--accent-tint-soft);
        border-color: var(--accent);
    }
    .apf-count {
        color: var(--text-faint);
    }
    .apf-foot {
        flex: 1;
    }
    .apf-show {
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
