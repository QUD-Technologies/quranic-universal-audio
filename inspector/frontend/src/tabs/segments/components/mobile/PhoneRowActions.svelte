<script lang="ts">
    /**
     * PhoneRowActions — the phone card's single row of 44px icon buttons.
     *
     * Replaces the desktop play/flag stack + 3×2 text-button grid. Edit Ref is
     * not here (the ✎ beside the ref opens it) and Play lives in the card's
     * meta line. Labels stay available as `aria-label` + `title`.
     *
     * Sized for a 360px phone: up to seven 44px buttons fit the card's inner
     * width, so the optional Go-to (accordion rows) and Flag (focused or
     * flagged rows) fit on one line. Review samples add Word timings; the
     * row wraps rather than overflow when all eight are shown.
     */
    import { editGate } from '../../../../lib/actions/editGate';
    import SegIcon, { type SegIconName } from './SegIcon.svelte';

    interface Action {
        key: string;
        icon: SegIconName;
        label: string;
        onClick: (e: MouseEvent) => void;
        disabled?: boolean;
        title?: string;
        gated?: boolean;
        tone?: 'danger' | 'warn' | 'accent';
        pressed?: boolean;
    }

    let { actions }: { actions: Action[] } = $props();
</script>

<div class="phone-actions" role="toolbar">
    {#each actions as a (a.key)}
        {#if a.gated}
            <button type="button" class="pa-btn pa-{a.key}" class:danger={a.tone === 'danger'}
                class:warn={a.tone === 'warn'} class:accent={a.tone === 'accent'}
                aria-label={a.label} title={a.title ?? a.label} aria-pressed={a.pressed}
                disabled={a.disabled} use:editGate onclick={a.onClick}><SegIcon name={a.icon} /></button>
        {:else}
            <button type="button" class="pa-btn pa-{a.key}" class:danger={a.tone === 'danger'}
                class:warn={a.tone === 'warn'} class:accent={a.tone === 'accent'}
                aria-label={a.label} title={a.title ?? a.label} aria-pressed={a.pressed}
                disabled={a.disabled} onclick={a.onClick}><SegIcon name={a.icon} /></button>
        {/if}
    {/each}
</div>

<style>
    .phone-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 4px;
        width: 100%;
    }
    .pa-btn {
        display: grid;
        place-items: center;
        flex: 1 1 0;
        min-width: 40px;
        max-width: 56px;
        height: 44px;
        color: var(--text-secondary);
        background: var(--panel-2);
        border: 1px solid var(--border-default);
        border-radius: var(--r-2);
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
    }
    .pa-btn:active:not(:disabled) {
        background: var(--panel);
        border-color: var(--accent);
    }
    .pa-btn:disabled {
        color: var(--text-faint);
        opacity: 0.55;
        cursor: not-allowed;
    }
    .pa-btn.danger {
        color: var(--bad-fg);
    }
    .pa-btn.warn,
    .pa-btn.warn[aria-pressed='true'] {
        color: var(--state-warn-fg);
    }
    .pa-btn.warn[aria-pressed='true'] {
        background: var(--state-warn-bg);
        border-color: var(--state-warn-border);
    }
    .pa-btn.accent {
        color: var(--accent);
    }
</style>
