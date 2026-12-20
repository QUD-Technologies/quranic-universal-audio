<script lang="ts">
    /**
     * PickerFacetStack — the desktop facet rail re-laid for a phone sheet or
     * page: wrapping 40px pills, no rail chrome, and zero-count options hidden
     * (on a phone they are noise, not information). Same toggle contract as
     * `PickerFilterRail`, so phone and desktop write the same filter store.
     */
    import type { Axis } from '../../catalog/schema-descriptor';
    import PickerFilterRail from './PickerFilterRail.svelte';

    let {
        axes,
        activeFilters,
        perFacetCounts,
        onToggle,
    }: {
        axes: Axis[];
        activeFilters: Record<string, Set<string>>;
        perFacetCounts: Record<string, Record<string, number>>;
        onToggle: (detail: { axis: string; tag: string }) => void;
    } = $props();
</script>

<div class="pfk">
    <PickerFilterRail {axes} {activeFilters} {perFacetCounts} on:toggle={(e) => onToggle(e.detail)} />
</div>

<style>
    .pfk :global(.rail) {
        padding: 0;
        border: none;
        overflow: visible;
        gap: var(--s-4);
    }
    .pfk :global(.pill.empty) {
        display: none;
    }
    .pfk :global(.pill) {
        min-height: 40px;
        padding-inline: 12px;
        font-size: 0.9rem;
    }
</style>
