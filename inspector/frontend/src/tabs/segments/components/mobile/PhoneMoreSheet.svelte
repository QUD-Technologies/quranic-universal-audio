<script lang="ts">
    /**
     * PhoneMoreSheet — the phone footer's ⋯ bottom sheet.
     *
     * Holds everything the two-row phone footer drops: the claim lifecycle
     * actions (claim / mark ready / unclaim, and the quality rating until the
     * delivery is marked ready — after that it lives in the footer row), the
     * History view, auto-save, and the playback preferences.
     */
    import { portal } from '../../../../lib/actions/portal';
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
    import MobileIcon from '../../../../lib/components/mobile/MobileIcon.svelte';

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
        close: m.common_action_close(),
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

    function onKey(e: KeyboardEvent): void {
        if (e.key === 'Escape') onClose();
    }
</script>

{#snippet toggleRow(icon: IconName, label: string, on: boolean, disabled: boolean, onToggle: () => void)}
    <button type="button" class="sheet-row" role="switch" aria-checked={on} {disabled} onclick={onToggle}>
        <Icon name={icon} size={18} />
        <span class="row-label">{label}</span>
        <span class="switch" class:on aria-hidden="true"><span class="knob"></span></span>
    </button>
{/snippet}

{#if open}
    <div class="sheet-backdrop" role="presentation" use:portal onclick={(e) => { if (e.target === e.currentTarget) onClose(); }} onkeydown={onKey}>
        <div class="sheet" role="dialog" aria-modal="true" aria-label={t.title}>
            <header class="sheet-head">
                <span class="sheet-grip" aria-hidden="true"></span>
                <h2 class="sheet-title">{t.title}</h2>
                <button type="button" class="sheet-close" aria-label={t.close} onclick={onClose}><MobileIcon name="close" /></button>
            </header>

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
        </div>
    </div>
{/if}

<style>
    .sheet-backdrop {
        position: fixed;
        inset: 0;
        z-index: 400;
        display: flex;
        align-items: flex-end;
        background: var(--scrim);
        animation: fade-in var(--t-fast) var(--ease-out-quart);
    }
    .sheet {
        width: 100%;
        max-height: 85dvh;
        overflow-y: auto;
        padding: 0 16px calc(16px + env(safe-area-inset-bottom, 0px));
        background: var(--panel);
        border-top: 1px solid var(--border-default);
        border-radius: 16px 16px 0 0;
        box-shadow: var(--shadow-pop);
        animation: sheet-up var(--t-slow) var(--ease-out-expo);
    }
    @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
    @keyframes sheet-up { from { transform: translateY(24px); opacity: 0; } to { transform: none; opacity: 1; } }
    .sheet-head {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 16px 0 8px;
    }
    .sheet-grip {
        position: absolute;
        top: 6px;
        left: 50%;
        width: 36px;
        height: 4px;
        margin-left: -18px;
        background: var(--border-strong);
        border-radius: 2px;
    }
    .sheet-title {
        margin: 0;
        font-size: var(--fs-h3);
        font-weight: 500;
        color: var(--text-primary);
    }
    .sheet-close {
        display: grid;
        place-items: center;
        width: 44px;
        height: 44px;
        margin-inline-end: -10px;
        color: var(--text-muted);
        background: transparent;
        border: none;
        cursor: pointer;
    }
    .sheet-section {
        display: flex;
        flex-direction: column;
        padding: 8px 0;
        border-top: 1px solid var(--border-quiet);
    }
    .sheet-label {
        margin: 4px 0 8px;
        font-size: var(--fs-meta);
        font-weight: 500;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--text-muted);
    }
    .sheet-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
    }
    .sheet-btn {
        min-height: 44px;
        padding: 0 16px;
        font-size: 0.95rem;
        color: var(--text-secondary);
        background: var(--panel-2);
        border: 1px solid var(--border-default);
        border-radius: var(--r-2);
        cursor: pointer;
    }
    .sheet-btn.accent {
        color: var(--accent);
        border-color: var(--accent-border-soft);
    }
    .sheet-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
    .sheet-row {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 48px;
        padding: 0 4px;
        font-size: 0.95rem;
        color: var(--text-primary);
        background: transparent;
        border: none;
        text-align: start;
        cursor: pointer;
    }
    .row-emoji {
        width: 18px;
        font-size: 16px;
        line-height: 1;
        text-align: center;
    }
    .row-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--accent);
    }
    .sheet-row.on {
        color: var(--accent);
    }
    .sheet-row:disabled {
        color: var(--text-faint);
        cursor: not-allowed;
    }
    .row-label {
        flex: 1;
    }
    .switch {
        position: relative;
        width: 40px;
        height: 24px;
        flex: none;
        background: var(--canvas-inset);
        border: 1px solid var(--border-default);
        border-radius: 12px;
        transition: background var(--t-fast);
    }
    .switch .knob {
        position: absolute;
        top: 2px;
        inset-inline-start: 2px;
        width: 18px;
        height: 18px;
        background: var(--text-muted);
        border-radius: 50%;
        transition: inset-inline-start var(--t-fast), background var(--t-fast);
    }
    .switch.on {
        background: var(--accent-tint);
        border-color: var(--accent);
    }
    .switch.on .knob {
        inset-inline-start: 18px;
        background: var(--accent);
    }
</style>
