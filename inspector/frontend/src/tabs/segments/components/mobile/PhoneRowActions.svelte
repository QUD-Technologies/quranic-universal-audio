<script lang="ts" module>
    import type { MobileIconName } from '../../../../lib/components/mobile/MobileIcon.svelte';

    /** One option of a chooser action (e.g. Merge ↑ / Merge ↓). */
    export interface PhoneActionChoice {
        key: string;
        icon: MobileIconName;
        label: string;
        onClick: (e: MouseEvent) => void;
        disabled?: boolean;
        title?: string;
    }

    export interface PhoneAction {
        key: string;
        icon: MobileIconName;
        label: string;
        /** Ignored when `choices` is set: the button opens the chooser. */
        onClick?: (e: MouseEvent) => void;
        disabled?: boolean;
        title?: string;
        gated?: boolean;
        tone?: 'danger' | 'warn' | 'accent';
        pressed?: boolean;
        /** Opens a small menu of options above the button instead of acting. */
        choices?: PhoneActionChoice[];
    }
</script>

<script lang="ts">
    /**
     * PhoneRowActions — the phone card's single row of 44px icon buttons.
     *
     * Replaces the desktop play/flag stack + 3×2 text-button grid. Edit Ref is
     * not here (the ✎ beside the ref opens it) and Play / Go to live in the
     * card's meta line. Merge is one button that asks "previous or next", which
     * leaves room for card-level actions such as Context. Labels stay available
     * as `aria-label` + `title`.
     */
    import { editGate } from '../../../../lib/actions/editGate';
    import MobileIcon from '../../../../lib/components/mobile/MobileIcon.svelte';

    let { actions }: { actions: PhoneAction[] } = $props();

    let openChooser: string | null = $state(null);
    let rootEl: HTMLDivElement | undefined = $state();

    // Any tap outside the open chooser closes it.
    $effect(() => {
        if (!openChooser) return;
        const onDown = (e: PointerEvent): void => {
            if (!rootEl?.querySelector('.pa-menu')?.contains(e.target as Node)
                && !(e.target as Element).closest?.(`.pa-${openChooser}`)) openChooser = null;
        };
        document.addEventListener('pointerdown', onDown, true);
        return () => document.removeEventListener('pointerdown', onDown, true);
    });

    function onAction(a: PhoneAction, e: MouseEvent): void {
        if (a.choices) {
            openChooser = openChooser === a.key ? null : a.key;
            return;
        }
        a.onClick?.(e);
    }

    function onChoice(c: PhoneActionChoice, e: MouseEvent): void {
        openChooser = null;
        c.onClick(e);
    }

    const allChoicesDisabled = (a: PhoneAction): boolean =>
        !!a.choices && a.choices.every((c) => c.disabled);
</script>

<div class="phone-actions" role="toolbar" bind:this={rootEl}>
    {#each actions as a (a.key)}
        <span class="pa-slot">
            {#if a.gated}
                <button type="button" class="pa-btn pa-{a.key}" class:danger={a.tone === 'danger'}
                    class:warn={a.tone === 'warn'} class:accent={a.tone === 'accent'} class:open={openChooser === a.key}
                    aria-label={a.label} title={a.title ?? a.label} aria-pressed={a.pressed}
                    aria-haspopup={a.choices ? 'menu' : undefined} aria-expanded={a.choices ? openChooser === a.key : undefined}
                    disabled={a.disabled || allChoicesDisabled(a)} use:editGate onclick={(e) => onAction(a, e)}><MobileIcon name={a.icon} /></button>
            {:else}
                <button type="button" class="pa-btn pa-{a.key}" class:danger={a.tone === 'danger'}
                    class:warn={a.tone === 'warn'} class:accent={a.tone === 'accent'} class:open={openChooser === a.key}
                    aria-label={a.label} title={a.title ?? a.label} aria-pressed={a.pressed}
                    aria-haspopup={a.choices ? 'menu' : undefined} aria-expanded={a.choices ? openChooser === a.key : undefined}
                    disabled={a.disabled || allChoicesDisabled(a)} onclick={(e) => onAction(a, e)}><MobileIcon name={a.icon} /></button>
            {/if}
            {#if a.choices && openChooser === a.key}
                <div class="pa-menu" role="menu" aria-label={a.label}>
                    {#each a.choices as c (c.key)}
                        <button type="button" role="menuitem" class="pa-menu-item pa-{c.key}"
                            title={c.title ?? c.label} disabled={c.disabled}
                            use:editGate onclick={(e) => onChoice(c, e)}>
                            <MobileIcon name={c.icon} size={18} /><span>{c.label}</span>
                        </button>
                    {/each}
                </div>
            {/if}
        </span>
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
    .pa-slot {
        position: relative;
        display: flex;
        flex: 1 1 0;
        min-width: 40px;
        max-width: 56px;
    }
    .pa-btn {
        display: grid;
        place-items: center;
        flex: 1 1 auto;
        height: 44px;
        color: var(--text-secondary);
        background: var(--panel-2);
        border: 1px solid var(--border-default);
        border-radius: var(--r-2);
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
    }
    .pa-btn:active:not(:disabled),
    .pa-btn.open {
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
    .pa-btn.accent,
    .pa-btn[aria-pressed='true']:not(.warn) {
        color: var(--accent);
    }
    /* Chooser: opens above the button, centred on it. */
    .pa-menu {
        position: absolute;
        bottom: calc(100% + 6px);
        left: 50%;
        z-index: 20;
        display: flex;
        flex-direction: column;
        min-width: max-content;
        padding: 4px;
        background: var(--panel);
        border: 1px solid var(--border-strong);
        border-radius: var(--r-3);
        box-shadow: var(--shadow-pop);
        transform: translateX(-50%);
    }
    .pa-menu-item {
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: 44px;
        padding: 0 14px;
        font: inherit;
        font-size: 0.9rem;
        color: var(--text-primary);
        text-align: start;
        white-space: nowrap;
        background: transparent;
        border: none;
        border-radius: var(--r-2);
        cursor: pointer;
    }
    .pa-menu-item:active:not(:disabled) {
        background: var(--panel-2);
    }
    .pa-menu-item:disabled {
        color: var(--text-faint);
        cursor: not-allowed;
    }
</style>
