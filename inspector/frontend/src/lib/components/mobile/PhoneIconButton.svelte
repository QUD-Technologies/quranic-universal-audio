<script lang="ts">
    /**
     * PhoneIconButton — one 40px square icon control for phone rows.
     *
     * Stretches with its row (`align-self: stretch`), so when a row-mate grows
     * (a wrapping reciter name) every control keeps the same top and bottom
     * edges. `pressed` renders the accent "on" state and sets `aria-pressed`;
     * leave it undefined for a plain action.
     */
    import type { Snippet } from 'svelte';

    let {
        label,
        pressed = undefined,
        disabled = false,
        optional = false,
        onclick,
        children,
    }: {
        label: string;
        pressed?: boolean;
        disabled?: boolean;
        /** A cell the shell player's fit may drop (`player-fit.ts`). */
        optional?: boolean;
        onclick: () => void;
        children: Snippet;
    } = $props();
</script>

<button
    type="button"
    class="pib"
    class:on={pressed === true}
    aria-pressed={pressed}
    aria-label={label}
    title={label}
    {disabled}
    data-fit={optional ? 'optional' : undefined}
    {onclick}
>{@render children()}</button>

<style>
    .pib {
        position: relative;
        box-sizing: border-box;
        flex: 0 0 40px;
        width: 40px;
        min-height: 40px;
        align-self: stretch;
        display: grid;
        place-items: center;
        padding: 0;
        color: var(--text-secondary);
        background: var(--panel-2);
        border: 1px solid var(--border-quiet);
        border-radius: var(--r-2);
        cursor: pointer;
    }
    .pib.on {
        color: var(--accent);
        background: var(--accent-tint);
        border-color: var(--accent);
    }
    .pib:disabled {
        opacity: 0.35;
        cursor: not-allowed;
    }
    .pib :global(img) {
        width: 20px;
        height: 20px;
        opacity: 0.8;
    }
    .pib.on :global(img) {
        opacity: 1;
    }
</style>
