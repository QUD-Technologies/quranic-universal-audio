<script lang="ts">
    /**
     * Phone-only key to the card's icon controls, shown at the top of the
     * Editing guide. The guide's illustrations are the desktop card; on a
     * phone the same actions are icons, so this maps each icon to its name.
     */
    import { i18n } from '../../../../lib/i18n/locale.svelte';
    import * as m from '../../../../lib/paraglide/messages';
    import { isPhone } from '../../../../lib/stores/viewport';
    import SegIcon, { type SegIconName } from './SegIcon.svelte';

    const rows = $derived((i18n.locale, [
        { icon: 'play', label: m.segments_mobile_legend_play() },
        { icon: 'edit', label: m.segments_row_edit_ref_button() },
        { icon: 'adjust', label: m.segments_row_adjust_button() },
        { icon: 'split', label: m.segments_row_split_button() },
        { icon: 'merge-up', label: m.segments_row_merge_up_button() },
        { icon: 'merge-down', label: m.segments_row_merge_down_button() },
        { icon: 'delete', label: m.segments_row_delete_button() },
        { icon: 'flag', label: m.segments_mobile_legend_flag() },
    ] as { icon: SegIconName; label: string }[]));
    const title = $derived((i18n.locale, m.segments_mobile_legend_title()));
    const tips = $derived((i18n.locale, m.segments_mobile_legend_tips()));
</script>

{#if $isPhone}
    <section class="legend" aria-label={title}>
        <h3 class="legend-title">{title}</h3>
        <ul class="legend-grid">
            {#each rows as r (r.icon)}
                <li class="legend-item"><span class="legend-icon"><SegIcon name={r.icon} size={18} /></span>{r.label}</li>
            {/each}
        </ul>
        <p class="legend-tips">{tips}</p>
    </section>
{/if}

<style>
    .legend {
        margin: 0 0 16px;
        padding: 12px;
        background: var(--panel);
        border: 1px solid var(--border-default);
        border-radius: var(--r-2);
    }
    .legend-title {
        margin: 0 0 8px;
        font-size: var(--fs-body);
        font-weight: 600;
        color: var(--text-primary);
    }
    .legend-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px 12px;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    .legend-item {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: var(--fs-meta);
        color: var(--text-secondary);
    }
    .legend-icon {
        display: grid;
        place-items: center;
        width: 32px;
        height: 32px;
        flex: none;
        color: var(--text-secondary);
        background: var(--panel-2);
        border: 1px solid var(--border-default);
        border-radius: var(--r-2);
    }
    .legend-tips {
        margin: 10px 0 0;
        font-size: var(--fs-meta);
        line-height: var(--lh-normal);
        color: var(--text-muted);
    }
</style>
