<script lang="ts">
    /**
     * DeliveryCard — one combination in the phone reciter page.
     *
     * Replaces a row of the desktop table without dropping a field:
     *   line 1  riwayah · style                        [state]
     *   line 2  context · year · channel ↗ (source link)
     *   line 3  coverage · bitrate · mode · hours   (coverage names the category)
     * Tapping the text opens the combination's vertical timeline; the actions
     * it allows (request, claim review, review request, align, discard, edit)
     * share one 40px row underneath.
     */
    import MobileIcon from '../../../../lib/components/mobile/MobileIcon.svelte';
    import StatePill from '../../../../lib/components/StatePill.svelte';
    import { localizeDigits } from '../../../../lib/i18n/format';
    import { i18n } from '../../../../lib/i18n/locale.svelte';
    import { vocabLabel } from '../../../../lib/i18n/vocab';
    import * as m from '../../../../lib/paraglide/messages';
    import type { PublicDelivery } from '../../../../lib/types/generated/schemas';
    import {
        bitrateLabel,
        channelDisplay,
        coverageLabel,
        SEP,
        totalHoursLabel,
    } from '../../../../lib/utils/delivery-label';
    import { can } from '../../../../lib/stores/capabilities';
    import DeliveryAlignControl from '../../views/DeliveryAlignControl.svelte';
    import StateTimeline from '../StateTimeline.svelte';

    let {
        delivery: d,
        expanded,
        dim = false,
        isAdmin,
        isOwner,
        canEdit,
        busy = false,
        onToggle,
        onPlay,
        onRequest,
        onReview,
        onClaimReview,
        onDiscard,
        onEdit,
    }: {
        delivery: PublicDelivery;
        expanded: boolean;
        /** Outside the dashboard's active filters (shown under "Other"). */
        dim?: boolean;
        isAdmin: boolean;
        isOwner: boolean;
        canEdit: boolean;
        busy?: boolean;
        onToggle: () => void;
        onPlay: () => void;
        onRequest: () => void;
        onReview: () => void;
        onClaimReview: () => void;
        onDiscard: () => void;
        onEdit: () => void;
    } = $props();

    const DISCARDABLE = new Set(['available_for_review', 'under_review', 'published']);
    const canAlign = can('intake.align');

    const t = $derived((i18n.locale, {
        play: m.dashboard_detail_play_combination_aria_label(),
        source: m.dashboard_detail_open_source_title(),
        request: m.dashboard_detail_request_button(),
        claim: m.dashboard_detail_claim_review_button(),
        claimTitle: m.dashboard_detail_claim_review_title(),
        review: m.dashboard_phone_detail_review_button(),
        discard: m.dashboard_detail_discard_button(),
        discardTitle: m.dashboard_detail_discard_title(),
        edit: m.dashboard_catalog_edit_delivery(),
    }));

    const title = $derived((i18n.locale,
        [vocabLabel('riwayah', d.riwayah), vocabLabel('style', d.style)].filter(Boolean).join(SEP)));
    const recording = $derived((i18n.locale, [
        d.recording_context ? vocabLabel('context', d.recording_context) : '',
        d.recording_year != null ? localizeDigits(d.recording_year) : '',
    ].filter(Boolean)));
    const audio = $derived((i18n.locale, [
        d.chapter_count > 0 ? coverageLabel(d) : '',
        d.bitrate_kbps_nominal != null || d.bitrate_mode ? bitrateLabel(d) : '',
        d.total_duration_sec != null ? totalHoursLabel(d) : '',
    ].filter(Boolean).map((part) => localizeDigits(part))));
    const channel = $derived(d.channel ? channelDisplay(d) : '');

    const canPlay = $derived(d.audio_category !== 'by_ayah');
    const canDiscard = $derived(isOwner && DISCARDABLE.has(d.bucket));
    const hasActions = $derived(
        d.bucket === 'available_for_request'
        || d.bucket === 'available_for_review'
        || (d.bucket === 'requested' && (isAdmin || $canAlign))
        || canDiscard
        || canEdit,
    );
</script>

<article class="dc" class:expanded class:dim>
    <div class="dc-main">
        {#if canPlay}
            <button type="button" class="dc-play" aria-label={t.play} onclick={onPlay}>
                <MobileIcon name="play" size={18} />
            </button>
        {:else}
            <span class="dc-play-gap" aria-hidden="true"></span>
        {/if}
        <button type="button" class="dc-text" aria-expanded={expanded} onclick={onToggle}>
            <span class="dc-titleline">
                <span class="dc-title">{title}</span>
                <span class="dc-state"><StatePill state={d.bucket} size="sm" /></span>
            </span>
            <!-- Each part is its own bidi island so Latin units and digits keep
                 their order inside an RTL line. -->
            {#if recording.length > 0}
                <span class="dc-meta">{#each recording as part, i (i)}{#if i > 0}{SEP}{/if}<bdi>{part}</bdi>{/each}</span>
            {/if}
            {#if audio.length > 0}
                <span class="dc-audio">{#each audio as part, i (i)}{#if i > 0}{SEP}{/if}<bdi>{part}</bdi>{/each}</span>
            {/if}
        </button>
    </div>

    {#if channel}
        <div class="dc-channel">
            {#if d.source_url}
                <a class="dc-source" href={d.source_url} target="_blank" rel="noopener noreferrer" title={t.source}>
                    {channel}<MobileIcon name="goto" size={12} />
                </a>
            {:else}
                <span>{channel}</span>
            {/if}
        </div>
    {/if}

    {#if expanded}
        <div class="dc-timeline">
            <StateTimeline delivery={d} vertical />
        </div>
    {/if}

    {#if hasActions}
        <div class="dc-actions">
            {#if d.bucket === 'available_for_request'}
                <button type="button" class="dc-btn primary" disabled={busy} onclick={onRequest}>{t.request}</button>
            {:else if d.bucket === 'available_for_review'}
                <button type="button" class="dc-btn primary" title={t.claimTitle} disabled={busy} onclick={onClaimReview}>{t.claim}</button>
            {:else if d.bucket === 'requested' && isAdmin}
                <button type="button" class="dc-btn" disabled={busy} onclick={onReview}>{t.review}</button>
            {/if}
            {#if d.bucket === 'requested'}
                <DeliveryAlignControl slug={d.slug} />
            {/if}
            {#if canDiscard}
                <button type="button" class="dc-btn discard" title={t.discardTitle} disabled={busy} onclick={onDiscard}>{t.discard}</button>
            {/if}
            {#if canEdit}
                <button type="button" class="dc-icon" aria-label={t.edit} title={t.edit} onclick={onEdit}>
                    <MobileIcon name="edit" size={18} />
                </button>
            {/if}
        </div>
    {/if}
</article>

<style>
    .dc {
        padding: var(--s-3) 0;
        border-bottom: 1px solid var(--border-quiet);
    }
    .dc.expanded {
        margin-inline: calc(var(--s-4) * -1);
        padding-inline: var(--s-4);
        background: var(--panel);
    }
    .dc-main {
        display: grid;
        grid-template-columns: 40px minmax(0, 1fr);
        column-gap: var(--s-3);
        align-items: start;
    }
    .dc-play,
    .dc-icon {
        display: grid;
        place-items: center;
        width: 40px;
        height: 40px;
        padding: 0;
        color: var(--text-secondary);
        background: transparent;
        border: 1px solid var(--border-default);
        border-radius: 50%;
        cursor: pointer;
    }
    .dc-play:active,
    .dc-icon:active {
        color: var(--accent);
        border-color: var(--accent);
        background: var(--accent-tint-soft);
    }
    .dc-play-gap { width: 40px; }
    .dc-text {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
        min-height: 40px;
        padding: 0;
        font: inherit;
        text-align: start;
        color: inherit;
        background: transparent;
        border: none;
        cursor: pointer;
    }
    .dc-text:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
        border-radius: var(--r-2);
    }
    .dc-titleline {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--s-2);
    }
    .dc-title {
        min-width: 0;
        font-size: var(--fs-row);
        font-weight: 500;
        color: var(--text-primary);
        line-height: 1.3;
    }
    .dc.dim .dc-title { color: var(--text-secondary); }
    .dc-meta {
        font-size: var(--fs-meta);
        color: var(--text-secondary);
    }
    .dc-audio {
        font-family: var(--font-mono);
        font-size: var(--fs-meta);
        color: var(--text-muted);
        font-variant-numeric: tabular-nums;
    }
    .dc-state {
        flex: none;
        padding-top: 2px;
    }
    .dc-channel {
        margin-top: var(--s-1);
        padding-inline-start: calc(40px + var(--s-3));
        font-size: var(--fs-meta);
        color: var(--text-secondary);
    }
    .dc-source {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        min-height: 40px;
        margin-block: -6px;
        color: var(--accent);
        text-decoration: none;
    }
    .dc-timeline {
        margin-top: var(--s-2);
        padding-inline-start: calc(40px + var(--s-3));
    }
    /* Every control in the action row is 40px tall on one top edge. */
    .dc-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--s-2);
        margin-top: var(--s-3);
        padding-inline-start: calc(40px + var(--s-3));
    }
    .dc-btn,
    .dc-actions :global(.lane) {
        box-sizing: border-box;
        height: 40px;
        padding: 0 var(--s-4);
        font-size: var(--fs-body);
        color: var(--text-secondary);
        background: transparent;
        border: 1px solid var(--border-default);
        border-radius: 999px;
        cursor: pointer;
    }
    .dc-btn.primary {
        color: var(--state-available-request-fg);
        background: var(--state-available-request-bg);
        border-color: var(--state-available-request-fg);
    }
    .dc-btn.discard {
        color: var(--btn-discard-fg);
        background: var(--btn-discard-bg);
        border-color: var(--btn-discard-border);
    }
    .dc-btn:disabled { opacity: 0.55; }
    .dc-actions :global(.align-ctl) {
        font-size: var(--fs-meta);
        gap: var(--s-2);
    }
    .dc-icon { margin-inline-start: auto; }
</style>
