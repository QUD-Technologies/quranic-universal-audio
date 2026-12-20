<script lang="ts">
    /**
     * SortRadios — the phone sort chooser: one 44px radio row per option.
     * Shared by the Segments picker's filter sheet and the Dashboard search
     * page, so both tabs sort with the same control.
     */
    let {
        label,
        value,
        options,
        onSelect,
    }: {
        label: string;
        value: string;
        options: { value: string; label: string }[];
        onSelect: (value: string) => void;
    } = $props();
</script>

<h3 class="sr-label">{label}</h3>
<div class="sr-list" role="radiogroup" aria-label={label}>
    {#each options as o (o.value)}
        <button type="button" class="sr-opt" role="radio" aria-checked={value === o.value}
            onclick={() => onSelect(o.value)}>
            <span class="sr-dot" aria-hidden="true"></span>{o.label}
        </button>
    {/each}
</div>

<style>
    .sr-label {
        margin: 0 0 4px;
        font-size: var(--fs-meta);
        font-weight: 500;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--text-muted);
    }
    .sr-list {
        display: flex;
        flex-direction: column;
    }
    .sr-opt {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 44px;
        padding: 0;
        font-size: 0.95rem;
        color: var(--text-secondary);
        background: transparent;
        border: none;
        text-align: start;
        cursor: pointer;
    }
    .sr-opt[aria-checked='true'] {
        color: var(--text-primary);
    }
    .sr-dot {
        flex: none;
        width: 18px;
        height: 18px;
        border: 2px solid var(--border-strong);
        border-radius: 50%;
    }
    .sr-opt[aria-checked='true'] .sr-dot {
        border-color: var(--accent);
        box-shadow: inset 0 0 0 3px var(--panel), inset 0 0 0 9px var(--accent);
    }
    .sr-opt:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
        border-radius: var(--r-2);
    }
</style>
