<script lang="ts" module>
    /** "Hafs An Asim" → "Hafs", "حفص عن عاصم" → "حفص": the narrator alone. */
    const NARRATOR_SEPARATOR = /\s+(?:An|عن|لە)\s+/;
    export function shortRiwayah(label: string): string {
        return label.split(NARRATOR_SEPARATOR)[0]!.trim();
    }
</script>

<script lang="ts">
    /**
     * PhoneReciterIdentity — the phone footer's reciter button body.
     *
     * Both names in full (Arabic over English, wrapping only when a name is
     * longer than the row). The delivery sits in the opposite corner as two
     * stacked lines: the riwayah — in full when it fits, else the narrator
     * alone ("Hafs") — and the recitation style. The review state rides as the
     * StatePill's dot; its label stays for assistive tech.
     */
    import StatePill from '../../../../lib/components/StatePill.svelte';
    import type { PublicBucket } from '../../../../lib/types/public-bucket';

    let {
        nameEn,
        nameAr = null,
        riwayah = '',
        style = '',
        bucket = null,
    }: {
        nameEn: string;
        nameAr?: string | null;
        riwayah?: string;
        style?: string;
        bucket?: PublicBucket | null;
    } = $props();

    const narrator = $derived(riwayah ? shortRiwayah(riwayah) : '');

    // Full riwayah when it fits the corner, narrator otherwise. Measured
    // against an offscreen copy of the full line, re-checked on resize.
    let lineEl: HTMLElement | undefined = $state();
    let fullEl: HTMLElement | undefined = $state();
    let fitsFull = $state(true);
    $effect(() => {
        if (!lineEl || !fullEl) return;
        void riwayah;
        const line = lineEl;
        const full = fullEl;
        const measure = (): void => {
            fitsFull = full.offsetWidth <= line.clientWidth;
        };
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(line);
        return () => ro.disconnect();
    });
</script>

{#snippet riwayahLine(label: string)}
    {#if bucket}<StatePill state={bucket} size="sm" />{/if}
    {#if label}<span>{label}</span>{/if}
{/snippet}

<span class="pri">
    <span class="names">
        {#if nameAr}<span class="name-ar" dir="rtl">{nameAr}</span>{/if}
        <span class="name-en" dir="ltr">{nameEn}</span>
    </span>
    <span class="tags">
        {#if bucket || riwayah}
            <span class="tag" bind:this={lineEl} title={riwayah}>
                {@render riwayahLine(fitsFull ? riwayah : narrator)}
            </span>
            <span class="tag measure" bind:this={fullEl} aria-hidden="true">{@render riwayahLine(riwayah)}</span>
        {/if}
        {#if style}<span class="tag">{style}</span>{/if}
    </span>
    <span class="switch" aria-hidden="true">⇄</span>
</span>

<style>
    .pri {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        width: 100%;
        min-width: 0;
    }
    .names {
        display: flex;
        flex-direction: column;
        flex: 0 1 auto;
        min-width: 0;
        line-height: 1.25;
    }
    .name-ar {
        font-family: var(--font-arabic, inherit);
        font-size: var(--fs-body);
        font-weight: 500;
        color: var(--text-primary);
        text-align: start;
    }
    .name-en {
        font-size: var(--fs-meta);
        color: var(--text-secondary);
        text-align: start;
    }
    .name-ar,
    .name-en {
        overflow-wrap: anywhere;
    }
    .tags {
        position: relative;
        flex: 1 0 0;
        min-width: min-content;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        font-size: 11px;
        line-height: 1.45;
        color: var(--text-muted);
    }
    .tag {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 4px;
        width: 100%;
        white-space: nowrap;
    }
    .tag.measure {
        position: absolute;
        width: auto;
        visibility: hidden;
        pointer-events: none;
    }
    .tag :global(.pill.sm) {
        padding: 0;
        background: none;
        border: none;
    }
    .tag :global(.pill.sm .label) {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }
    .switch {
        flex: none;
        align-self: center;
        color: var(--text-faint);
    }
</style>
