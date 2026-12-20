<script lang="ts">
    /**
     * PhoneSheet — the phones' bottom sheet: scrim, grip, title, close.
     *
     * Content is free-form; the row vocabulary every sheet shares is styled
     * here so the sheets read the same: `.sheet-section` (ruled group),
     * `.sheet-label` (small caps heading), `.sheet-row` (48px row: icon ·
     * `.row-label` · trailing control), `.switch` + `.knob` (toggle, add `.on`),
     * `.sheet-actions` + `.sheet-btn` (wrapping button group), `.row-value`
     * (muted trailing value), `.sheet-sub` + `.sheet-sub-label` (a labelled
     * free-form block, e.g. an inline picker).
     */
    import type { Snippet } from 'svelte';

    import { portal } from '../../actions/portal';
    import { i18n } from '../../i18n/locale.svelte';
    import * as m from '../../paraglide/messages';
    import MobileIcon from './MobileIcon.svelte';

    let {
        open,
        title,
        onClose,
        children,
    }: {
        open: boolean;
        title: string;
        onClose: () => void;
        children: Snippet;
    } = $props();

    const closeLabel = $derived((i18n.locale, m.common_action_close()));

    function onKey(e: KeyboardEvent): void {
        if (e.key === 'Escape') onClose();
    }
</script>

{#if open}
    <div class="sheet-backdrop" role="presentation" use:portal onclick={(e) => { if (e.target === e.currentTarget) onClose(); }} onkeydown={onKey}>
        <div class="sheet" role="dialog" aria-modal="true" aria-label={title}>
            <header class="sheet-head">
                <span class="sheet-grip" aria-hidden="true"></span>
                <h2 class="sheet-title">{title}</h2>
                <button type="button" class="sheet-close" aria-label={closeLabel} onclick={onClose}><MobileIcon name="close" /></button>
            </header>
            {@render children()}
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
    .sheet :global(.sheet-section) {
        display: flex;
        flex-direction: column;
        padding: 8px 0;
        border-top: 1px solid var(--border-quiet);
    }
    .sheet :global(.sheet-label) {
        margin: 4px 0 8px;
        font-size: var(--fs-meta);
        font-weight: 500;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--text-muted);
    }
    .sheet :global(.sheet-actions) {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
    }
    .sheet :global(.sheet-btn) {
        min-height: 44px;
        padding: 0 16px;
        font-size: 0.95rem;
        color: var(--text-secondary);
        background: var(--panel-2);
        border: 1px solid var(--border-default);
        border-radius: var(--r-2);
        cursor: pointer;
    }
    .sheet :global(.sheet-btn.accent) {
        color: var(--accent);
        border-color: var(--accent-border-soft);
    }
    .sheet :global(.sheet-btn:disabled) {
        opacity: 0.5;
        cursor: not-allowed;
    }
    .sheet :global(.sheet-row) {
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
    .sheet :global(.row-emoji) {
        width: 18px;
        font-size: 16px;
        line-height: 1;
        text-align: center;
    }
    .sheet :global(.row-dot) {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--accent);
    }
    .sheet :global(.sheet-row.on) {
        color: var(--accent);
    }
    .sheet :global(.sheet-row:disabled) {
        color: var(--text-faint);
        cursor: not-allowed;
    }
    .sheet :global(.row-label) {
        flex: 1;
    }
    .sheet :global(.row-value) {
        color: var(--text-muted);
        font-size: var(--fs-meta);
    }
    .sheet :global(.sheet-sub) {
        display: flex;
        flex-direction: column;
        gap: var(--s-2);
        padding: var(--s-2) 4px var(--s-1);
    }
    .sheet :global(.sheet-sub-label) {
        font-size: 0.95rem;
        color: var(--text-primary);
    }
    .sheet :global(.switch) {
        position: relative;
        width: 40px;
        height: 24px;
        flex: none;
        background: var(--canvas-inset);
        border: 1px solid var(--border-default);
        border-radius: 12px;
        transition: background var(--t-fast);
    }
    .sheet :global(.switch .knob) {
        position: absolute;
        top: 2px;
        inset-inline-start: 2px;
        width: 18px;
        height: 18px;
        background: var(--text-muted);
        border-radius: 50%;
        transition: inset-inline-start var(--t-fast), background var(--t-fast);
    }
    .sheet :global(.switch.on) {
        background: var(--accent-tint);
        border-color: var(--accent);
    }
    .sheet :global(.switch.on .knob) {
        inset-inline-start: 18px;
        background: var(--accent);
    }
</style>
