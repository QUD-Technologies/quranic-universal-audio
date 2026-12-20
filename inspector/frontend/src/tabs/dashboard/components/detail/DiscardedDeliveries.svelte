<script lang="ts">
    /**
     * Admin-only list of a reciter's discarded combinations (desktop and phone
     * reciter detail). Owners can retry a failed cleanup or un-discard.
     */
    import MobileIcon from '../../../../lib/components/mobile/MobileIcon.svelte';
    import StatePill from '../../../../lib/components/StatePill.svelte';
    import { localizeDigits } from '../../../../lib/i18n/format';
    import { i18n } from '../../../../lib/i18n/locale.svelte';
    import { vocabLabel } from '../../../../lib/i18n/vocab';
    import * as m from '../../../../lib/paraglide/messages';
    import type { AdminDelivery } from '../../../../lib/types/generated/schemas';
    import { SEP } from '../../../../lib/utils/delivery-label';

    let {
        deliveries,
        isOwner,
        canEdit,
        busySlug = null,
        onEdit,
        onDiscard,
        onUndiscard,
    }: {
        deliveries: AdminDelivery[];
        isOwner: boolean;
        canEdit: boolean;
        busySlug?: string | null;
        onEdit: (_d: AdminDelivery) => void;
        onDiscard: (_d: AdminDelivery) => void;
        onUndiscard: (_d: AdminDelivery) => void;
    } = $props();

    const t = $derived((i18n.locale, {
        aria: m.dashboard_detail_discarded_aria_label(),
        heading: m.dashboard_detail_discarded_heading(),
        visibility: m.dashboard_detail_discarded_note_visibility(),
        owner: m.dashboard_detail_discarded_note_owner(),
        undiscard: m.dashboard_detail_undiscard_button(),
        pending: m.dashboard_detail_cleanup_pending(),
        failed: m.dashboard_detail_cleanup_failed(),
        retry: m.dashboard_detail_retry_discard(),
        edit: m.dashboard_catalog_edit_delivery(),
        count: localizeDigits(deliveries.length),
    }));

    function combo(d: AdminDelivery): string {
        void i18n.locale;
        return [
            vocabLabel('riwayah', d.riwayah),
            vocabLabel('style', d.style),
            d.recording_context ? vocabLabel('context', d.recording_context) : '',
            d.recording_year ? localizeDigits(d.recording_year) : '',
        ].filter(Boolean).join(SEP);
    }
</script>

<section class="discarded-section" aria-label={t.aria}>
    <h3>{t.heading}<span class="count">{t.count}</span></h3>
    <p class="note">{t.visibility}{#if isOwner}{' '}{t.owner}{/if}</p>
    <ul class="discarded-list">
        {#each deliveries as d (d.slug)}
            <li>
                <div class="d-row">
                    <span class="d-combo">{combo(d)}</span>
                    <StatePill state={'discarded'} size="sm" />
                    {#if canEdit}
                        <button type="button" class="edit-icon" aria-label={t.edit} title={t.edit} onclick={() => onEdit(d)}>
                            <MobileIcon name="edit" size={14} />
                        </button>
                    {/if}
                </div>
                {#if d.visibility_reason}
                    <p class="d-reason">{d.visibility_reason}</p>
                {/if}
                {#if d.cleanup_status === 'pending'}
                    <p class="d-cleanup">{t.pending}</p>
                {:else if d.cleanup_status === 'failed'}
                    <p class="d-cleanup error">{t.failed}</p>
                {/if}
                {#if isOwner}
                    <div class="d-actions">
                        {#if d.cleanup_status === 'failed'}
                            <button type="button" class="undiscard-btn" disabled={busySlug === d.slug} onclick={() => onDiscard(d)}>{t.retry}</button>
                        {/if}
                        <button
                            type="button"
                            class="undiscard-btn"
                            disabled={d.cleanup_status === 'pending' || d.cleanup_status === 'failed'}
                            onclick={() => onUndiscard(d)}
                        >{t.undiscard}</button>
                    </div>
                {/if}
            </li>
        {/each}
    </ul>
</section>

<style>
    .discarded-section {
        margin-top: var(--s-5);
        padding-top: var(--s-4);
        border-top: 1px dashed var(--border-quiet);
    }
    h3 {
        font-size: var(--fs-body);
        font-weight: 500;
        color: var(--text-secondary);
        margin: 0 0 var(--s-1);
    }
    .count {
        margin-inline-start: var(--s-2);
        color: var(--text-faint);
        font-weight: 400;
        font-size: var(--fs-meta);
    }
    .note {
        margin: 0 0 var(--s-3);
        font-size: var(--fs-meta);
        color: var(--text-faint);
    }
    .discarded-list {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: var(--s-2);
    }
    li {
        background: var(--panel);
        border: 1px solid var(--border-quiet);
        border-radius: var(--r-2);
        padding: var(--s-3);
        opacity: 0.85;
    }
    .d-row {
        display: flex;
        align-items: center;
        gap: var(--s-3);
    }
    .d-combo {
        flex: 1;
        min-width: 0;
        color: var(--text-secondary);
        font-size: var(--fs-meta);
    }
    .d-reason {
        margin: var(--s-1) 0 0;
        font-size: var(--fs-meta);
        color: var(--text-muted);
        font-style: italic;
    }
    .d-cleanup {
        margin: var(--s-1) 0 0;
        font-size: var(--fs-meta);
        color: var(--text-muted);
    }
    .d-cleanup.error { color: var(--state-error-fg); }
    .d-actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--s-2);
        margin-top: var(--s-2);
    }
    .edit-icon {
        display: grid;
        place-items: center;
        width: 26px;
        height: 26px;
        padding: 0;
        border: 1px solid var(--border-default);
        border-radius: 50%;
        background: transparent;
        color: var(--text-muted);
        cursor: pointer;
    }
    .edit-icon:hover {
        color: var(--accent);
        border-color: var(--accent);
    }
    .undiscard-btn {
        background: transparent;
        border: 1px solid var(--border-default);
        color: var(--text-secondary);
        border-radius: var(--r-2);
        padding: 4px 10px;
        font-size: 11px;
        cursor: pointer;
    }
    .undiscard-btn:hover {
        color: var(--text-primary);
        border-color: var(--accent);
    }
    .undiscard-btn:disabled {
        opacity: 0.55;
        cursor: not-allowed;
    }
    /* Touch: the edit icon and both owner buttons become 40px targets. */
    @media (pointer: coarse) {
        .edit-icon {
            width: 40px;
            height: 40px;
        }
        .undiscard-btn {
            height: 40px;
            padding: 0 var(--s-4);
            font-size: var(--fs-body);
        }
    }
</style>
