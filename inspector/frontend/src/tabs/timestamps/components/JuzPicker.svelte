<script lang="ts">
    /**
     * Juz' range for the shuffle — a double-height trigger beside the shuffle
     * button plus a drop-up with preset chips (All · Juz ʿAmma · Custom) over a
     * 6×5 grid of the 30 ajzāʾ, styled like the surah picker. Any cell click
     * switches to Custom (see `stores/shuffle-juz`). `open` is parent-owned so
     * the footer can keep it and the reciter drop-up mutually exclusive.
     * `inline` renders the presets + grid alone, always shown (phone sheet).
     */
    import { onMount } from 'svelte';

    import { clickOutside } from '../../../lib/actions/click-outside';
    import { localizeDigits } from '../../../lib/i18n/format';
    import { i18n } from '../../../lib/i18n/locale.svelte';
    import * as m from '../../../lib/paraglide/messages';
    import { ALL_JUZ, type JuzStarts, loadJuzStarts } from '../../../lib/utils/juz';
    import { getSurahInfo, surahInfoReady } from '../../../lib/utils/surah-info';
    import { type JuzPreset, setJuzPreset, shuffleJuz, toggleJuz } from '../stores/shuffle-juz';
    import { juzSummary } from '../utils/juz-summary';

    let { open = false, ontoggle = () => {}, onclose = () => {}, inline = false }: {
        open?: boolean;
        ontoggle?: () => void;
        onclose?: () => void;
        inline?: boolean;
    } = $props();

    let namesReady = $state(false);
    let starts = $state<JuzStarts>([]);
    onMount(() => {
        void surahInfoReady.then(() => { namesReady = true; }).catch(() => {});
        void loadJuzStarts()
            .then((s) => { starts = s; })
            .catch((e: unknown) => console.error('Juz picker: juz starts load failed', e));
    });

    const rtl = $derived(['ar', 'ckb'].includes(i18n.locale));
    const digits = (n: number): string => localizeDigits(n, i18n.locale);

    /** Each cell: juz' number + the surah/ayah it opens on. */
    const cells = $derived.by(() => {
        (void i18n.locale);
        const info = namesReady ? getSurahInfo() : {};
        return ALL_JUZ.map((n) => {
            const start = starts[n - 1];
            if (!start) return { n, name: '', ref: '' };
            const [surah, ayah] = start;
            const s = info[String(surah)];
            const nameAr = s?.name_ar.replace(/^سُورَةُ\s*/, '') ?? '';
            const name = rtl && nameAr ? nameAr : (s?.name_en ?? '');
            return { n, name, ref: `${digits(surah)}:${digits(ayah)}` };
        });
    });

    const preset = $derived($shuffleJuz.preset);
    const selected = $derived(new Set(preset === 'all' ? [] : $shuffleJuz.selected));
    const constrained = $derived(selected.size > 0);

    const value = $derived((i18n.locale, juzSummary($shuffleJuz, digits)));

    const presets = $derived.by((): { key: JuzPreset; label: string }[] => {
        (void i18n.locale);
        return [
            { key: 'all', label: m.ts_footer_juz_preset_all() },
            { key: 'amma', label: m.ts_footer_juz_preset_amma() },
            { key: 'custom', label: m.ts_footer_juz_preset_custom() },
        ];
    });

    function onKeydown(ev: KeyboardEvent): void {
        if (ev.key === 'Escape') { ev.stopPropagation(); onclose(); }
    }
</script>

{#snippet panelBody()}
    <div class="head">
        <span class="title">{m.ts_footer_juz_dialog_label()}</span>
        <div class="chips" role="group">
            {#each presets as p (p.key)}
                <button
                    type="button" class="chip" class:on={preset === p.key}
                    aria-pressed={preset === p.key}
                    onclick={() => setJuzPreset(p.key)}
                >{p.label}</button>
            {/each}
        </div>
    </div>
    <div class="grid">
        {#each cells as c (c.n)}
            <button
                type="button" class="cell" class:active={selected.has(c.n)}
                aria-pressed={selected.has(c.n)}
                aria-label={m.ts_mushaf_juz({ n: digits(c.n) })}
                onclick={() => toggleJuz(c.n)}
            >
                <span class="top">
                    <span class="num">{digits(c.n)}</span>
                    <span class="ref">{c.ref}</span>
                </span>
                {#if c.name}<span class="name">{c.name}</span>{/if}
            </button>
        {/each}
    </div>
    <p class="hint">{inline ? m.ts_phone_juz_hint() : m.ts_footer_juz_hint()}</p>
{/snippet}

{#if inline}
    <div class="juz-inline" dir={rtl ? 'rtl' : 'ltr'}>{@render panelBody()}</div>
{:else}
<div class="juz-wrap" use:clickOutside={() => { if (open) onclose(); }}>
    <button
        type="button" class="juz-btn" class:on={constrained}
        aria-haspopup="dialog" aria-expanded={open}
        aria-label={m.ts_footer_juz_trigger_title({ value })}
        title={m.ts_footer_juz_trigger_title({ value })}
        onclick={ontoggle}
    >
        <span class="cap">{m.ts_footer_juz_caption()}</span>
        <span class="val">{value}</span>
    </button>

    {#if open}
        <div
            class="pop" role="dialog" tabindex="-1" dir={rtl ? 'rtl' : 'ltr'}
            aria-label={m.ts_footer_juz_dialog_label()}
            onkeydown={onKeydown}
        >
            {@render panelBody()}
        </div>
    {/if}
</div>
{/if}

<style>
    .juz-wrap { position: relative; display: flex; }
    /* Double-height trigger, same chrome as the shuffle button beside it. */
    .juz-btn {
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1px;
        min-width: 44px;
        padding: 0 var(--s-2);
        color: var(--text-muted);
        background: var(--panel-2);
        border: 1px solid var(--border-quiet);
        border-radius: var(--r-2);
        cursor: pointer;
        font: inherit;
        line-height: 1.1;
        white-space: nowrap;
        transition: color var(--t-fast), background var(--t-fast), border-color var(--t-fast);
    }
    .juz-btn:hover { color: var(--text-primary); border-color: var(--border-strong); background: var(--panel); }
    .juz-btn.on { color: var(--accent); background: var(--accent-tint); border-color: var(--accent); }
    .cap {
        font-size: 9.5px;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--text-faint);
    }
    .juz-btn.on .cap { color: inherit; opacity: 0.75; }
    .val { font-size: var(--fs-meta); font-variant-numeric: tabular-nums; }

    .pop {
        position: absolute;
        bottom: calc(100% + var(--s-2));
        inset-inline-start: 0;
        z-index: 50;
        width: min(600px, calc(100vw - var(--s-4) * 2));
        padding: var(--s-2);
        display: flex;
        flex-direction: column;
        gap: var(--s-2);
        background: var(--panel);
        border: 1px solid var(--border-default);
        border-radius: var(--r-3);
        box-shadow: var(--shadow-pop);
        outline: none;
    }
    @media (max-width: 760px) {
        .pop {
            position: fixed;
            inset-inline: var(--s-4);
            bottom: calc(var(--player-h, 72px) + var(--s-6));
            width: auto;
            max-height: 76vh;
            overflow-y: auto;
        }
        .grid { grid-template-columns: repeat(5, 1fr); }
    }
    .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: var(--s-2);
        padding-bottom: var(--s-2);
        border-bottom: 1px solid var(--border-quiet);
    }
    .title { font-size: var(--fs-meta); color: var(--text-muted); }
    .chips { display: flex; flex-wrap: wrap; gap: 4px; }
    .chip {
        padding: 3px 10px;
        background: var(--panel-2);
        border: 1px solid var(--border-quiet);
        border-radius: 999px;
        color: var(--text-muted);
        cursor: pointer;
        font: inherit;
        font-size: var(--fs-meta);
        line-height: 1.4;
        white-space: nowrap;
        transition: color var(--t-fast), background var(--t-fast), border-color var(--t-fast);
    }
    .chip:hover { color: var(--text-primary); border-color: var(--border-strong); background: var(--panel); }
    .chip.on { color: var(--accent); background: var(--accent-tint); border-color: var(--accent); }

    /* 6 columns × 5 rows — cell chrome matches the surah picker's. */
    .grid {
        display: grid;
        grid-template-columns: repeat(6, 1fr);
        gap: 3px;
    }
    .cell {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        justify-content: flex-start;
        gap: 3px;
        min-height: 47px;
        padding: 6px 7px;
        background: transparent;
        border: 1px solid var(--border-quiet);
        border-radius: var(--r-2);
        color: var(--text-secondary);
        cursor: pointer;
        font: inherit;
        text-align: start;
        overflow: hidden;
        transition: border-color var(--t-fast), color var(--t-fast), background var(--t-fast);
    }
    .cell:hover { border-color: var(--border-strong); color: var(--text-primary); background: var(--panel-2); }
    .cell.active { border-color: var(--accent); color: var(--accent); background: var(--accent-tint); }
    .num {
        font-family: var(--font-mono);
        font-size: 13px;
        font-variant-numeric: tabular-nums;
        line-height: 1;
    }
    /* Number + opening verse on one row; the full surah name below wraps
       rather than truncating. */
    .top {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 4px;
        width: 100%;
    }
    .ref {
        font-family: var(--font-mono);
        font-size: 10px;
        font-variant-numeric: tabular-nums;
        color: var(--text-faint);
    }
    .name {
        width: 100%;
        font-size: 10.5px;
        line-height: 1.25;
        overflow-wrap: anywhere;
        color: var(--text-muted);
    }
    .cell:hover .ref, .cell:hover .name { color: var(--text-secondary); }
    .cell.active .ref, .cell.active .name { color: inherit; opacity: 0.85; }
    .hint {
        margin: 0;
        font-size: var(--fs-meta);
        color: var(--text-faint);
    }
    /* Inline (phone sheet): the grid spans the sheet, presets on their own row. */
    /* The sheet already titles it; five columns keep surah names whole. */
    .juz-inline .title { display: none; }
    .juz-inline .head { justify-content: flex-start; }
    .juz-inline .chip { min-height: 40px; padding-inline: var(--s-3); }
    .juz-inline .grid { grid-template-columns: repeat(5, minmax(0, 1fr)); }
</style>
