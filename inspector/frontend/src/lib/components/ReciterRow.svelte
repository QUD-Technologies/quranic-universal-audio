<script lang="ts">
    /**
     * ReciterRow — single catalog row primitive used by CatalogTable.
     *
     * Layout (left to right):
     *   [Play] [Name en + Arabic + country + state-stack] (spacer) [count pills]
     *
     * `visibleDeliveries` is the post-facet subset of the reciter's
     * combinations; counts shown on the row reflect that subset (so the
     * row "honors" the user's active filters).
     */
    import { createEventDispatcher } from 'svelte';

    import { localizeDigits } from '$lib/i18n/format';
    import { localeStore, tr } from '$lib/i18n/locale-store';
    import * as m from '$lib/paraglide/messages';

    import { vocabLabel } from '$lib/i18n/vocab';

    import { isPhone } from '../stores/viewport';
    import type { PublicDelivery, PublicReciter } from '../types/generated/schemas';
    import { BUCKET_PRIORITY, type PublicBucket } from '../types/public-bucket';
    import { countryName } from '../utils/delivery-label';
    import MobileIcon from './mobile/MobileIcon.svelte';
    import StatePill from './StatePill.svelte';

    export let reciter: PublicReciter;
    export let visibleDeliveries: PublicDelivery[];
    export let showPlay = true;

    const dispatch = createEventDispatcher<{
        click: void;
        play: void;
    }>();

    function onPlay(ev: Event): void {
        ev.stopPropagation();
        dispatch('play');
    }

    // Buckets that drop out of the displayed pill stack as soon as any
    // non-suppressible bucket is present on the reciter's combinations.
    const SUPPRESSIBLE: ReadonlySet<PublicBucket> = new Set([
        'available_for_request',
        'requested',
    ]);

    $: visibleBuckets = computeVisibleBuckets(visibleDeliveries);
    $: combinationCount = visibleDeliveries.length;
    $: riwayahCount = new Set(visibleDeliveries.map((d) => d.riwayah)).size;
    $: styleCount = new Set(visibleDeliveries.map((d) => d.style)).size;

    $: playAriaLabel = tr($localeStore, m.common_reciter_row_play_aria_label({ name: reciter.name }));
    $: combinationLabel = tr($localeStore, localizeDigits(m.common_reciter_row_combination_count({ count: combinationCount })));
    $: riwayahLabel = tr($localeStore, localizeDigits(m.common_reciter_row_riwayah_count({ count: riwayahCount })));
    $: styleLabel = tr($localeStore, localizeDigits(m.common_reciter_row_style_count({ count: styleCount })));

    // Phone meta line: one plain-text line instead of three count chips. A
    // dimension with a single value names it ("Hafs An Asim") — more useful
    // than "1 riwayah"; the combination count only appears when there are
    // several (one combination is already fully described by the other two).
    $: phoneMeta = $isPhone
        ? computePhoneMeta(visibleDeliveries, [combinationLabel, riwayahLabel, styleLabel])
        : '';

    function computePhoneMeta(
        dels: PublicDelivery[],
        [combos, riwayahsLabel, stylesLabel]: [string, string, string],
    ): string {
        if (dels.length === 0) return '';
        const riwayahs = [...new Set(dels.map((d) => d.riwayah))];
        const styles = [...new Set(dels.map((d) => d.style))];
        const parts: string[] = [];
        if (dels.length > 1) parts.push(combos);
        parts.push(riwayahs.length === 1 && riwayahs[0] ? vocabLabel('riwayah', riwayahs[0]) : riwayahsLabel);
        parts.push(styles.length === 1 && styles[0] ? vocabLabel('style', styles[0]) : stylesLabel);
        return parts.filter(Boolean).join(' · ');
    }

    function computeVisibleBuckets(dels: PublicDelivery[]): PublicBucket[] {
        const present = new Set<PublicBucket>(dels.map((d) => d.bucket));
        const nonSuppressible = [...present].filter((b) => !SUPPRESSIBLE.has(b));
        const survivors: ReadonlySet<PublicBucket> =
            nonSuppressible.length > 0 ? new Set(nonSuppressible) : present;
        return BUCKET_PRIORITY.filter((b) => survivors.has(b));
    }
</script>

<div
    class="row"
    class:no-ar={!reciter.name_ar}
    role="button"
    tabindex="0"
    on:click={() => dispatch('click')}
    on:keydown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            dispatch('click');
        }
    }}
>
    {#if showPlay}
        <button
            type="button"
            class="play"
            aria-label={playAriaLabel}
            on:click={onPlay}
            disabled={combinationCount === 0}
        ><MobileIcon name="play" size={$isPhone ? 18 : 14} /></button>
    {:else}
        <span class="play-spacer" aria-hidden="true"></span>
    {/if}

    <div class="left">
        <div class="name-line">
            <span class="name">{reciter.name}</span>
            {#if reciter.name_ar}
                <span class="name-ar" dir="rtl">{reciter.name_ar}</span>
            {/if}
            {#if reciter.country}
                <span class="country">{countryName(reciter.country, $localeStore)}</span>
            {/if}
        </div>
        {#if phoneMeta}
            <p class="meta">{phoneMeta}</p>
        {/if}
        {#if visibleBuckets.length > 0}
            <div class="states">
                {#each visibleBuckets as bucket (bucket)}
                    <StatePill state={bucket} size="sm" />
                {/each}
            </div>
        {/if}
    </div>

    <div class="right">
        {#if combinationCount > 0}
            <span class="pill">{combinationLabel}</span>
            <span class="pill">{riwayahLabel}</span>
            <span class="pill">{styleLabel}</span>
        {/if}
    </div>
</div>

<style>
    /* Row reads as a rounded pill: side-inset margin so the hover
       background doesn't bleed to the page edges, and a soft accent
       tint on hover that matches the ReciterChip family elsewhere.
       Bottom border dropped — at rounded radii a bottom rule looks
       cut off. Rhythm comes from row padding alone. */
    .row {
        display: grid;
        grid-template-columns: 36px minmax(0, 1fr) auto;
        align-items: center;
        gap: var(--s-3);
        padding: var(--s-3) var(--s-3);
        margin-inline: var(--s-2);
        border-radius: var(--r-3);
        transition: background var(--t-fast), border-color var(--t-fast);
        cursor: pointer;
    }
    .row:hover {
        background: var(--accent-tint-soft);
    }
    .row:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: -2px;
        border-radius: var(--r-3);
    }

    .play, .play-spacer {
        width: 28px; height: 28px;
        border-radius: 50%;
        border: 1px solid var(--border-default);
        background: transparent;
        color: var(--text-muted);
        display: flex; align-items: center; justify-content: center;
        cursor: pointer;
        transition: color var(--t-fast), border-color var(--t-fast), background var(--t-fast);
    }
    .play-spacer { border: none; }
    .play:hover:not(:disabled) {
        color: var(--accent);
        border-color: var(--accent);
        background: var(--accent-tint-soft);
    }
    .play:disabled { opacity: 0.3; cursor: default; }

    .left {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    .name-line {
        display: flex;
        align-items: baseline;
        gap: var(--s-3);
        min-width: 0;
        flex-wrap: wrap;
    }
    .name {
        font-size: var(--fs-row);
        color: var(--text-primary);
        font-weight: 450;
    }
    .name-ar {
        font-size: var(--fs-meta);
        color: var(--text-secondary);
        font-family: var(--font-arabic, inherit);
    }
    .country {
        font-size: var(--fs-meta);
        color: var(--text-faint);
    }
    .states {
        display: flex;
        flex-wrap: wrap;
        gap: var(--s-2);
    }

    .right {
        display: flex;
        align-items: center;
        gap: var(--s-2);
        flex-wrap: wrap;
        justify-content: flex-end;
    }
    .pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 8px;
        font-size: var(--fs-meta);
        color: var(--text-muted);
        background: var(--panel-2);
        border: 1px solid var(--border-quiet);
        border-radius: var(--r-2);
        white-space: nowrap;
    }
    @media (max-width: 720px) {
        .pill { font-size: 10.5px; padding: 1px 6px; }
    }
    /* Phone: names get the full width and wrap — never one word per line,
       never ellipsized. Arabic name first (the reciter's own name, in the
       Arabic face), English under it, state pills top-end, then one meta
       line. Country lives in the detail page. */
    @media (max-width: 640px) {
        .row {
            grid-template-columns: 40px minmax(0, 1fr) auto;
            grid-template-areas:
                "play ar states"
                "play en en"
                "play meta meta";
            column-gap: var(--s-3);
            row-gap: 2px;
            align-items: start;
            padding: var(--s-3) var(--s-2);
            margin-inline: 0;
            border-radius: var(--r-2);
        }
        .row.no-ar {
            grid-template-areas:
                "play en states"
                "play meta meta";
        }
        .left, .name-line { display: contents; }
        .play, .play-spacer {
            grid-area: play;
            align-self: center;
            width: 40px;
            height: 40px;
        }
        .name-ar {
            grid-area: ar;
            justify-self: start;
            font-size: 1.15rem;
            line-height: 1.45;
            color: var(--text-primary);
        }
        .name {
            grid-area: en;
            justify-self: start;
            font-size: var(--fs-row);
            line-height: 1.35;
            color: var(--text-secondary);
        }
        .row.no-ar .name { color: var(--text-primary); }
        .country, .right { display: none; }
        .states {
            grid-area: states;
            flex-direction: column;
            align-items: flex-end;
            gap: 4px;
            padding-top: 3px;
        }
        .meta {
            grid-area: meta;
            margin: 2px 0 0;
            font-size: var(--fs-meta);
            line-height: 1.4;
            color: var(--text-muted);
        }
    }
</style>
