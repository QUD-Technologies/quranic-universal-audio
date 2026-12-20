<script lang="ts">
    /**
     * Bar for the Requests queue's batch CPU align: shows how many slug
     * rows are ticked (max ``max``, the owner-set batch cap) and queues them in one call.
     * The server runs them one at a time on the CPU lane, starting the next
     * when one ends. The parent owns the selection; this only reports intent.
     */
    import { i18n } from '../../../../../lib/i18n/locale.svelte';
    import * as m from '../../../../../lib/paraglide/messages';

    interface Props {
        count: number;
        /** Most rows one batch may queue. */
        max: number;
        busy: boolean;
        /** Refusals / errors from the last batch call, one line each. */
        notes: string[];
        onQueue: () => void;
        onClear: () => void;
    }
    let { count, max, busy, notes, onQueue, onClear }: Props = $props();
    const goLabel = $derived((i18n.locale, m.dashboard_align_batch_go()));
</script>

{#if count > 0 || notes.length > 0}
    <div class="batch" role="region" aria-label={goLabel}>
        {#if count > 0}
            <div class="batch-row">
                <span class="batch-count">
                    {(i18n.locale, m.dashboard_align_batch_selected({ count, max }))}
                </span>
                <span class="batch-hint">{(i18n.locale, m.dashboard_align_batch_hint())}</span>
                <span class="batch-spacer"></span>
                <button class="btn" disabled={busy} onclick={onClear}>
                    {(i18n.locale, m.dashboard_align_batch_clear())}
                </button>
                <button class="btn primary" disabled={busy} onclick={onQueue}>
                    {busy ? (i18n.locale, m.dashboard_align_batch_busy()) : goLabel}
                </button>
            </div>
        {/if}
        {#each notes as note, i (i)}
            <p class="batch-note">{note}</p>
        {/each}
    </div>
{/if}

<style>
    .batch {
        display: flex;
        flex-direction: column;
        gap: var(--s-1);
        margin: var(--s-2) 0;
        padding: var(--s-2) var(--s-3);
        border: 1px solid var(--accent);
        border-radius: var(--r-2);
        background: var(--canvas-inset);
    }
    .batch-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--s-2) var(--s-3);
    }
    .batch-count {
        font-size: var(--fs-meta);
        font-weight: 600;
        color: var(--text-primary);
        font-variant-numeric: tabular-nums;
    }
    .batch-hint {
        font-size: 11px;
        color: var(--text-faint);
    }
    .batch-spacer {
        flex: 1;
    }
    .batch-note {
        margin: 0;
        font-size: 11px;
        color: var(--state-error-fg);
        word-break: break-word;
    }
    .btn {
        padding: 6px 14px;
        border-radius: var(--r-2);
        font: 500 var(--fs-meta) / 1 var(--font-sans);
        border: 1px solid var(--border-default);
        background: transparent;
        color: var(--text-secondary);
        cursor: pointer;
    }
    .btn:hover {
        color: var(--text-primary);
        border-color: var(--border-strong);
    }
    .btn.primary {
        border-color: var(--accent);
        color: var(--accent);
    }
    .btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }
    /* Phone: 40px buttons. */
    @media (max-width: 640px) {
        .btn {
            min-height: 40px;
            padding: 0 var(--s-4);
            font-size: var(--fs-body);
        }
    }
</style>
