<script lang="ts" module>
    export interface CategoryPill {
        key: string;
        label: string;
        count: number;
        /** Count colour class shared with the desktop accordion summary. */
        countClass: string;
    }

    export interface PillContextAll {
        label: string;
        /** Context rows are on for the open category's cards. */
        on: boolean;
        onToggle: () => void;
    }

    export interface PillGuide {
        label: string;
        unread: boolean;
        onOpen: (e: MouseEvent) => void;
    }
</script>

<script lang="ts">
    /**
     * Phone (≤ 640px) stand-in for the validation accordion headers: one
     * horizontally scrolling strip of category pills. Tapping a pill does
     * exactly what opening its accordion does — it sets the shared open
     * category — so card pinning, waveform prep and audio pre-warm are
     * untouched. Tapping the active pill returns to the chapter view.
     * The active category's guide "?" and its show/hide-all-context switch
     * sit pinned at the strip's end.
     */
    import { tick } from 'svelte';

    import MobileIcon from '../../../../lib/components/mobile/MobileIcon.svelte';

    let {
        pills,
        active,
        guide = null,
        contextAll = null,
        label,
        onSelect,
    }: {
        pills: CategoryPill[];
        active: string | null;
        guide?: PillGuide | null;
        contextAll?: PillContextAll | null;
        label: string;
        onSelect: (key: string | null) => void;
    } = $props();

    let scroller: HTMLDivElement | undefined = $state();

    // Keep the active pill in view when it changes (deep links, restores).
    $effect(() => {
        const key = active;
        if (!key || !scroller) return;
        void tick().then(() => {
            const el = scroller?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
            el?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
        });
    });
</script>

<div class="val-pills-bar">
    <div class="val-pills" role="tablist" aria-label={label} bind:this={scroller}>
        {#each pills as pill (pill.key)}
            <button
                type="button"
                role="tab"
                class="val-pill"
                class:active={active === pill.key}
                data-key={pill.key}
                aria-selected={active === pill.key}
                onclick={() => onSelect(active === pill.key ? null : pill.key)}
            >
                <span class="val-pill-label">{pill.label}</span>
                <span class="val-pill-count {pill.countClass}">{pill.count}</span>
            </button>
        {/each}
    </div>
    {#if contextAll}
        <button
            type="button"
            class="val-pills-ctx"
            class:on={contextAll.on}
            aria-pressed={contextAll.on}
            aria-label={contextAll.label}
            title={contextAll.label}
            onclick={contextAll.onToggle}
        ><MobileIcon name="context" size={20} /></button>
    {/if}
    {#if guide}
        <button
            type="button"
            class="val-guide-btn val-pills-guide"
            class:unread={guide.unread}
            aria-label={guide.label}
            title={guide.label}
            onclick={guide.onOpen}
        >?</button>
    {/if}
</div>

<style>
    .val-pills-bar {
        position: sticky;
        top: 0;
        z-index: 3;
        display: flex;
        align-items: center;
        gap: var(--s-2);
        padding-block: var(--s-1);
        margin-bottom: var(--s-2);
        background: var(--canvas);
    }
    .val-pills {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        gap: var(--s-2);
        overflow-x: auto;
        scrollbar-width: none;
        overscroll-behavior-x: contain;
        -webkit-overflow-scrolling: touch;
    }
    .val-pills::-webkit-scrollbar {
        display: none;
    }
    .val-pill {
        flex: 0 0 auto;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 40px;
        padding: 0 14px;
        font: inherit;
        font-size: 0.85rem;
        color: var(--text-secondary);
        white-space: nowrap;
        background: var(--panel);
        border: 1px solid var(--border-default);
        border-radius: var(--r-pill);
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
    }
    .val-pill.active {
        color: var(--text-primary);
        background: var(--accent-tint);
        border-color: var(--accent);
    }
    .val-pill-count {
        padding: 0 5px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        border-radius: var(--r-pill);
    }
    .val-pill-count.has-errors {
        color: var(--bad-fg);
    }
    .val-pill-count.has-warnings {
        color: var(--warn-fg);
    }
    .val-pills-ctx {
        flex: 0 0 auto;
        width: 40px;
        height: 40px;
        display: grid;
        place-items: center;
        padding: 0;
        color: var(--text-secondary);
        background: var(--panel-2);
        border: 1px solid var(--border-quiet);
        border-radius: var(--r-2);
        cursor: pointer;
    }
    .val-pills-ctx.on {
        color: var(--accent);
        background: var(--accent-tint);
        border-color: var(--accent);
    }
    /* The guide button keeps its validation.css look; it never shrinks. */
    .val-pills-guide {
        order: 0;
        flex: 0 0 auto;
    }
</style>
