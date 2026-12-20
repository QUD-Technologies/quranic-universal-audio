<script lang="ts" module>
    export interface PhoneSelectOption {
        value: string;
        label: string;
    }
</script>

<script lang="ts">
    /**
     * PhoneSelect — the phone replacement for a native `<select>`.
     *
     * A field-shaped button shows the current choice; tapping it opens a
     * centered card titled with the field's label, one 44px row per option
     * (the current one checked). Picking an option closes the card. No native
     * picker, no keyboard.
     */
    import { tick } from 'svelte';

    import Modal from '../Modal.svelte';
    import MobileIcon from './MobileIcon.svelte';

    let {
        value,
        options,
        label,
        placeholder = '—',
        disabled = false,
        onChange,
    }: {
        value: string;
        options: PhoneSelectOption[];
        /** The field's label — also the card's title and the button's name. */
        label: string;
        /** Shown when `value` matches no option. */
        placeholder?: string;
        disabled?: boolean;
        onChange: (_value: string) => void;
    } = $props();

    let open = $state(false);
    const current = $derived(options.find((o) => o.value === value)?.label ?? '');

    // Report the pick only after the card has closed and handed focus back
    // to the field: that focus move would cancel a smooth scroll the caller
    // starts (e.g. a jump-to-section).
    async function pick(v: string): Promise<void> {
        open = false;
        if (v === value) return;
        await tick();
        onChange(v);
    }
</script>

<button type="button" class="ps-field" {disabled} aria-haspopup="dialog" aria-label={`${label}: ${current || placeholder}`}
    onclick={() => (open = true)}>
    <span class="ps-value" class:empty={!current}>{current || placeholder}</span>
    <MobileIcon name="chevron-down" size={18} />
</button>

<Modal {open} title={label} size="narrow" elevated on:close={() => (open = false)}>
    <ul class="ps-list" role="listbox" aria-label={label}>
        {#each options as o (o.value)}
            <li>
                <button type="button" class="ps-option" role="option" aria-selected={o.value === value}
                    class:on={o.value === value} onclick={() => pick(o.value)}>
                    <span class="ps-label">{o.label}</span>
                    {#if o.value === value}<MobileIcon name="check" size={18} />{/if}
                </button>
            </li>
        {/each}
    </ul>
</Modal>

<style>
    .ps-field {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--s-2);
        width: 100%;
        box-sizing: border-box;
        min-height: 44px;
        padding: 0 var(--s-3);
        font: inherit;
        font-size: var(--fs-row);
        text-align: start;
        color: var(--text-primary);
        background: var(--canvas);
        border: 1px solid var(--border-default);
        border-radius: var(--r-2);
        cursor: pointer;
    }
    .ps-field:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 1px;
    }
    .ps-field:disabled {
        opacity: 0.55;
        cursor: not-allowed;
    }
    .ps-field :global(svg) {
        flex: none;
        color: var(--text-muted);
    }
    .ps-value {
        min-width: 0;
        overflow-wrap: anywhere;
    }
    .ps-value.empty {
        color: var(--text-muted);
    }
    .ps-list {
        list-style: none;
        margin: 0;
        padding: var(--s-1) 0;
        min-width: min(320px, 80vw);
    }
    .ps-option {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--s-3);
        width: 100%;
        min-height: 44px;
        padding: var(--s-2) var(--s-4);
        font: inherit;
        font-size: var(--fs-row);
        text-align: start;
        color: var(--text-secondary);
        background: transparent;
        border: none;
        cursor: pointer;
    }
    .ps-option.on {
        color: var(--accent);
        font-weight: 500;
    }
    .ps-option:active {
        background: var(--panel);
    }
    .ps-label {
        min-width: 0;
        overflow-wrap: anywhere;
    }
</style>
