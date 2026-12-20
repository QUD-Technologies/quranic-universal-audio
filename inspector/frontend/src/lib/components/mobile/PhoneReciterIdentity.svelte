<script lang="ts" module>
    /** "Hafs An Asim" → "Hafs", "حفص عن عاصم" → "حفص": the narrator alone. */
    const NARRATOR_SEPARATOR = /\s+(?:An|عن|لە)\s+/;
    export function shortRiwayah(label: string): string {
        return label.split(NARRATOR_SEPARATOR)[0]!.trim();
    }
</script>

<script lang="ts">
    /**
     * PhoneReciterIdentity — the phone footers' reciter button body (Segments
     * footer, shell player).
     *
     * Both names in full (Arabic over English, wrapping only when a name is
     * longer than the row). The delivery sits in the opposite corner as two
     * stacked lines: the riwayah — in full when it fits, else the narrator
     * alone ("Hafs") — and the recitation style. The review state rides as the
     * StatePill's dot; its label stays for assistive tech.
     */
    import { i18n } from '../../i18n/locale.svelte';
    import StatePill from '../StatePill.svelte';
    import type { IdentityWidths } from '../../stores/player-fit';
    import type { PublicBucket } from '../../types/public-bucket';

    let {
        nameEn,
        nameAr = null,
        riwayah = '',
        style = '',
        bucket = null,
        switchable = true,
        showTags = true,
        oneName = false,
        onMeasure,
    }: {
        nameEn: string;
        nameAr?: string | null;
        riwayah?: string;
        style?: string;
        bucket?: PublicBucket | null;
        /** Show the ⇄ hint — false when tapping has nothing to switch to. */
        switchable?: boolean;
        /** False drops the riwayah/style corner (the shell player's fit). */
        showTags?: boolean;
        /** True shows only the locale's own name (the shell player's fit). */
        oneName?: boolean;
        /** Reports the widths this identity needs, chrome of the button it
         *  fills included — the shell player fits its one row with them. */
        onMeasure?: (w: IdentityWidths) => void;
    } = $props();

    const narrator = $derived(riwayah ? shortRiwayah(riwayah) : '');
    /** The locale's own name: Arabic for ar / ckb when there is one. */
    const arabicFirst = $derived(!!nameAr && (i18n.locale === 'ar' || i18n.locale === 'ckb'));
    const showAr = $derived(!!nameAr && (!oneName || arabicFirst));
    const showEn = $derived(!oneName || !arabicFirst);

    // Full riwayah only when it fits beside the names on one line each;
    // otherwise the narrator alone, so the names keep the room before they
    // ever wrap. Measured from offscreen unwrapped copies, re-checked on resize.
    const GAP_PX = 8;
    let rootEl: HTMLElement | undefined = $state();
    let measureEl: HTMLElement | undefined = $state();
    let switchEl: HTMLElement | undefined = $state();
    let fitsFull = $state(true);
    $effect(() => {
        if (!rootEl || !measureEl) return;
        void riwayah;
        void nameAr;
        void nameEn;
        void arabicFirst;
        const root = rootEl;
        const m = measureEl;
        const sw = switchEl;
        const switchW = (): number => sw?.offsetWidth ?? 0;
        const measure = (): void => {
            const widths = (sel: string): number =>
                Math.max(0, ...[...m.querySelectorAll<HTMLElement>(sel)].map((e) => e.offsetWidth));
            const names = widths('.m-name');
            const corner = Math.max(widths('.m-full'), widths('.m-style'));
            fitsFull = names + corner + switchW() + 2 * GAP_PX <= root.clientWidth;
            if (onMeasure) {
                // The button's padding + border around this root.
                const host = root.parentElement;
                const chrome = host ? host.offsetWidth - root.offsetWidth : 0;
                const sw = switchW();
                const minCorner = Math.max(widths('.m-narrow'), widths('.m-style'));
                const extra = (sw ? sw + GAP_PX : 0) + chrome;
                const own = widths(arabicFirst ? '.m-name.name-ar' : '.m-name.name-en');
                onMeasure({
                    names: Math.ceil(names + extra),
                    oneName: Math.ceil(own + extra),
                    tags: minCorner ? Math.ceil(minCorner + GAP_PX) : 0,
                });
            }
        };
        // observe() fires once after the next layout, so the first measure
        // reads clean geometry instead of forcing a layout mid-update.
        const ro = new ResizeObserver(measure);
        ro.observe(root);
        return () => ro.disconnect();
    });
</script>

{#snippet riwayahLine(label: string)}
    {#if bucket}<StatePill state={bucket} size="sm" />{/if}
    {#if label}<span>{label}</span>{/if}
{/snippet}

<span class="pri" bind:this={rootEl}>
    <span class="names">
        {#if showAr}<span class="name-ar" dir="rtl">{nameAr}</span>{/if}
        {#if showEn}<span class="name-en" dir="ltr">{nameEn}</span>{/if}
    </span>
    <span class="tags" class:hidden={!showTags}>
        {#if bucket || riwayah}
            <span class="tag" title={riwayah}>
                {@render riwayahLine(fitsFull ? riwayah : narrator)}
            </span>
        {/if}
        {#if style}<span class="tag">{style}</span>{/if}
    </span>
    {#if switchable}<span class="switch" bind:this={switchEl} aria-hidden="true">⇄</span>{/if}
    <span class="measure" bind:this={measureEl} aria-hidden="true">
        {#if nameAr}<span class="m-name name-ar">{nameAr}</span>{/if}
        <span class="m-name name-en">{nameEn}</span>
        <span class="m-full tag">{@render riwayahLine(riwayah)}</span>
        {#if bucket || riwayah}<span class="m-narrow tag">{@render riwayahLine(narrator)}</span>{/if}
        {#if style}<span class="m-style tag">{style}</span>{/if}
    </span>
</span>

<style>
    .pri {
        position: relative;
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
    /* The Arabic name sits flush with the English one: left on an LTR
       page, right on an RTL page (its own dir is rtl either way). */
    .name-ar {
        font-family: var(--font-arabic, inherit);
        font-size: var(--fs-body);
        font-weight: 500;
        color: var(--text-primary);
        text-align: left;
    }
    :global([dir='rtl']) .name-ar {
        text-align: right;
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
    .tags.hidden { display: none; }
    .tag {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 4px;
        width: 100%;
        white-space: nowrap;
    }
    .measure {
        position: absolute;
        visibility: hidden;
        pointer-events: none;
        font-size: 11px;
    }
    .measure > span {
        position: absolute;
        width: max-content;
        white-space: nowrap;
    }
    .measure .name-ar {
        font-size: var(--fs-body);
    }
    .measure .name-en {
        font-size: var(--fs-meta);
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
