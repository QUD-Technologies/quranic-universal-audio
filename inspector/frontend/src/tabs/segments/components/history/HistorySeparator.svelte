<script lang="ts">
    /**
     * HistorySeparator — the phone stand-in for HistoryArrows. Before and
     * after cards are stacked rows on a phone, so a labelled rule between
     * them ("2 → 1" merge, "1 → 3" split, "1 → 0" delete) says what the arrow
     * geometry did, without measuring cards.
     */
    import { localizeDigits } from '../../../../lib/i18n/format';
    import { i18n } from '../../../../lib/i18n/locale.svelte';

    let { before, after }: { before: number; after: number } = $props();

    const label = $derived((i18n.locale, {
        before: localizeDigits(String(before)),
        after: localizeDigits(String(after)),
    }));
</script>

<div class="seg-history-sep" role="separator">
    <span class="sep-label">
        {label.before}
        <svg class="sep-arrow" viewBox="0 0 16 10" width="16" height="10" aria-hidden="true">
            <path d="M1 5h13M10 1l4 4-4 4" />
        </svg>
        {label.after}
    </span>
</div>

<style>
    .seg-history-sep {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 6px 0;
        color: var(--text-muted);
        font-family: var(--font-mono);
        font-size: 12px;
    }
    .seg-history-sep::before,
    .seg-history-sep::after {
        content: '';
        flex: 1;
        border-top: 1px dashed var(--border-default);
    }
    .sep-label {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }
    .sep-arrow {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.6;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    :global([dir='rtl']) .sep-arrow {
        transform: scaleX(-1);
    }
</style>
