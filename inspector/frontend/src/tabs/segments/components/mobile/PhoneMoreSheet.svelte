<script lang="ts">
    /**
     * PhoneMoreSheet — the phone footer's ⋯ bottom sheet.
     *
     * Holds everything the two-row phone footer drops: the claim lifecycle
     * actions (claim / mark ready / unclaim, and the quality rating until the
     * delivery is marked ready — after that it lives in the footer row), the
     * History view, auto-save, and the playback preferences.
     */
    import type { ReciterTask } from '../../../../lib/api/reciter-task';
    import ClaimButton from '../../../../lib/components/ClaimButton.svelte';
    import { i18n } from '../../../../lib/i18n/locale.svelte';
    import Icon from '../../../../lib/icons/Icon.svelte';
    import type { IconName } from '../../../../lib/icons/index';
    import * as m from '../../../../lib/paraglide/messages';
    import { currentUser } from '../../../../lib/stores/current-user';
    import { openGuidesGate } from '../../../../lib/stores/guides-gate';
    import { allGuidesRead } from '../../guides/registry';
    import { autoSaveEnabled, toggleAutoSave } from '../../stores/autosave';
    import { historyVisible } from '../../stores/history';
    import { autoPlayEnabled, autoScrollEnabled, segmentEndChimeEnabled } from '../../stores/playback';
    import { isSampleMode } from '../../stores/samples';
    import QualityStatusControl from '../footer/QualityStatusControl.svelte';
    import PhoneSheet from '../../../../lib/components/mobile/PhoneSheet.svelte';

    let {
        open,
        slug,
        task,
        busy,
        writeable,
        onClose,
        onClaimed,
        onMarkReady,
        onUnclaim,
        onQualityChanged,
        onToggleHistory,
        onToggleAutoPlay,
        onToggleAutoScroll,
        onToggleChime,
    }: {
        open: boolean;
        slug: string;
        task: ReciterTask | null;
        busy: boolean;
        writeable: boolean;
        onClose: () => void;
        onClaimed: () => void;
        onMarkReady: () => void;
        onUnclaim: () => void;
        onQualityChanged: () => void;
        onToggleHistory: () => void;
        onToggleAutoPlay: () => void;
        onToggleAutoScroll: () => void;
        onToggleChime: () => void;
    } = $props();

    const markedReady = $derived(!!task?.row.marked_ready);
    const guidesUnread = $derived($currentUser.hf_user_id != null && !allGuidesRead($currentUser.guides_read, true));
    const showReciter = $derived(!!slug && !markedReady && !$isSampleMode);
    const t = $derived((i18n.locale, {
        title: m.segments_mobile_more_title(),
        reciter: m.segments_mobile_more_reciter(),
        playback: m.segments_mobile_more_playback(),
        markReady: m.segments_footer_mark_ready_button(),
        unclaim: m.segments_footer_unclaim_button(),
        history: $historyVisible ? m.segments_footer_history_back_title() : m.segments_footer_history_label(),
        guides: m.segments_guide_entry_label(),
        guidesUnread: m.segments_guide_unread_aria_label(),
        autosave: m.segments_mobile_more_autosave(),
        autoplay: m.segments_mobile_more_autoplay(),
        autoscroll: m.segments_mobile_more_autoscroll(),
        chime: m.segments_mobile_more_chime(),
    }));

    function run(fn: () => void): () => void {
        return () => {
            fn();
            onClose();
        };
    }
</script>

{#snippet toggleRow(icon: IconName, label: string, on: boolean, disabled: boolean, onToggle: () => void)}
    <button type="button" class="sheet-row" role="switch" aria-checked={on} {disabled} onclick={onToggle}>
        <Icon name={icon} size={18} />
        <span class="row-label">{label}</span>
        <span class="switch" class:on aria-hidden="true"><span class="knob"></span></span>
    </button>
{/snippet}

<PhoneSheet {open} title={t.title} {onClose}>
    {#if showReciter}
        <section class="sheet-section" aria-label={t.reciter}>
            <h3 class="sheet-label">{t.reciter}</h3>
            <div class="sheet-actions">
                <ClaimButton {slug} {task} onClaimed={() => { onClaimed(); onClose(); }} />
                {#if task?.predicates.can_mark_ready}
                    <button type="button" class="sheet-btn accent" disabled={busy} onclick={run(onMarkReady)}>{t.markReady}</button>
                {/if}
                {#if task?.predicates.can_release}
                    <button type="button" class="sheet-btn" disabled={busy} onclick={run(onUnclaim)}>{t.unclaim}</button>
                {/if}
                <QualityStatusControl {slug} {task} onChanged={onQualityChanged} />
            </div>
        </section>
    {/if}

    <section class="sheet-section">
        <button type="button" class="sheet-row" class:on={$historyVisible} onclick={run(onToggleHistory)}>
            <Icon name={$historyVisible ? 'arrow-left' : 'history'} size={18} />
            <span class="row-label">{t.history}</span>
        </button>
        <button type="button" class="sheet-row" onclick={run(() => openGuidesGate('browse'))}>
            <span class="row-emoji" aria-hidden="true">📖</span>
            <span class="row-label">{t.guides}</span>
            {#if guidesUnread}<span class="row-dot" aria-label={t.guidesUnread}></span>{/if}
        </button>
        {#if writeable}
            {@render toggleRow('bolt', t.autosave, $autoSaveEnabled || $isSampleMode, $isSampleMode, () => toggleAutoSave(!$autoSaveEnabled))}
        {/if}
    </section>

    <section class="sheet-section" aria-label={t.playback}>
        <h3 class="sheet-label">{t.playback}</h3>
        {@render toggleRow('autoplay', t.autoplay, $autoPlayEnabled, false, onToggleAutoPlay)}
        {@render toggleRow('autoscroll', t.autoscroll, $autoScrollEnabled, false, onToggleAutoScroll)}
        {@render toggleRow('whistle', t.chime, $autoPlayEnabled && $segmentEndChimeEnabled, !$autoPlayEnabled, onToggleChime)}
    </section>
</PhoneSheet>
