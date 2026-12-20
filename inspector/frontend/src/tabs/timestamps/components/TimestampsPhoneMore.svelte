<script lang="ts">
    /**
     * Timestamps phone player — the ⋯ button and its bottom sheet: everything
     * the two phone rows drop. Every row writes the store the desktop control
     * writes (display toggles via `utils/display-actions`, the reading-line
     * settings via `recitation-settings`, Mushaf prefs via `stores/mushaf`).
     *
     * Analysis view: Display (letters, phonemes, karaoke wipe, tajweed rules,
     * highlight colour — the analysis toggles hide for a word-level-only
     * recitation), Reading line, Playback (loop word, juz' range, download),
     * Reciter (Readings, Hafs). Mushaf view: tajweed colours, letter-by-letter
     * read-along, highlight colour, the Mushaf settings, download, Readings.
     * The juz' grid opens in a second sheet; tajweed rules and Readings open
     * full screen.
     */
    import { localizeDigits } from '../../../lib/i18n/format';
    import { i18n } from '../../../lib/i18n/locale.svelte';
    import * as m from '../../../lib/paraglide/messages';
    import MobileIcon from '../../../lib/components/mobile/MobileIcon.svelte';
    import PhoneIconButton from '../../../lib/components/mobile/PhoneIconButton.svelte';
    import PhoneSheet from '../../../lib/components/mobile/PhoneSheet.svelte';
    import Modal from '../../../lib/components/Modal.svelte';
    import HighlightColorPicker from '../../../lib/components/player/HighlightColorPicker.svelte';
    import {
        cycleUpcoming,
        eyeIconName,
        recitationAvailable,
        recitationConfigStore,
        recitationOpen,
        SIZE_MAX,
        SIZE_MIN,
        sizeDown,
        sizeUp,
        toggleGranularity,
    } from '../../../lib/recitation-animation/recitation-settings';
    import { isHafs } from '../../../lib/riwayat';
    import { playerContext } from '../../../lib/stores/player-context';
    import MushafSettings from '../mushaf/MushafSettings.svelte';
    import { highlightWipe, showLetters, showPhonemes, wordProfile } from '../stores/display';
    import { mushafActive, mushafLetters, mushafTajweed } from '../stores/mushaf';
    import { loopTarget } from '../stores/playback';
    import { shuffleJuz } from '../stores/shuffle-juz';
    import { toggleLetters, toggleLoop, togglePhonemes, toggleWipe } from '../utils/display-actions';
    import { juzSummary } from '../utils/juz-summary';
    import JuzPicker from './JuzPicker.svelte';
    import ReadingProfile from './ReadingProfile.svelte';
    import TajweedSettingsPanel from './TajweedSettingsPanel.svelte';

    let { download, canDownload }: { download: () => void; canDownload: boolean } = $props();

    type Panel = 'more' | 'juz' | 'tajweed' | 'readings' | null;
    let panel = $state<Panel>(null);

    const config = $derived($recitationConfigStore);
    const slug = $derived($playerContext.delivery?.slug ?? '');
    const hafs = $derived(isHafs($playerContext.delivery?.riwayah));
    const digits = (n: number): string => localizeDigits(n, i18n.locale);

    const t = $derived((i18n.locale, {
        more: m.ts_phone_more_title(),
        display: m.ts_phone_section_display(),
        line: m.ts_phone_section_line(),
        playback: m.ts_phone_section_playback(),
        reciter: m.ts_phone_section_reciter(),
        letters: m.ts_shortcuts_label_letters(),
        phonemes: m.ts_shortcuts_label_phonemes(),
        wipe: m.ts_phone_wipe(),
        tajweedRules: m.ts_footer_tajweed_settings_title(),
        highlight: m.common_player_highlight_colour_label(),
        showLine: m.ts_phone_show_line(),
        letterByLetter: m.common_player_granularity_char_title(),
        upcoming: m.ts_phone_upcoming(),
        textSize: m.common_player_text_size_group(),
        smaller: m.common_player_size_down_label(),
        larger: m.common_player_size_up_label(),
        loop: m.ts_footer_loop_word_title(),
        juz: m.ts_footer_juz_dialog_label(),
        download: m.common_player_download_label(),
        readings: m.ts_readings_title(),
        mushafTajweed: m.ts_phone_mushaf_tajweed(),
        mushafSettings: m.ts_mushaf_settings_title(),
        upcomingState: {
            'eye-full': m.common_player_upcoming_state_full(),
            'eye-dim': m.common_player_upcoming_state_dim(),
            'eye-hidden': m.common_player_upcoming_state_hidden(),
        }[eyeIconName(config)],
        juzValue: juzSummary($shuffleJuz, digits),
    }));

    function close(): void {
        panel = null;
    }
    function then(fn: () => void): () => void {
        return () => {
            fn();
            close();
        };
    }
</script>

{#snippet switchRow(label: string, on: boolean, onToggle: () => void)}
    <button type="button" class="sheet-row" role="switch" aria-checked={on} onclick={onToggle}>
        <span class="row-label">{label}</span>
        <span class="switch" class:on aria-hidden="true"><span class="knob"></span></span>
    </button>
{/snippet}

{#snippet navRow(label: string, value: string, onOpen: () => void)}
    <button type="button" class="sheet-row" onclick={onOpen}>
        <span class="row-label">{label}</span>
        {#if value}<span class="row-value">{value}</span>{/if}
        <span class="chev" aria-hidden="true">›</span>
    </button>
{/snippet}

<PhoneIconButton label={t.more} onclick={() => (panel = 'more')}>
    <MobileIcon name="more" />
</PhoneIconButton>

<PhoneSheet open={panel === 'more'} title={t.more} onClose={close}>
    <section class="sheet-section" aria-label={t.display}>
        <h3 class="sheet-label">{t.display}</h3>
        {#if $mushafActive}
            {@render switchRow(t.mushafTajweed, $mushafTajweed, () => mushafTajweed.update((v) => !v))}
            {@render switchRow(t.letterByLetter, $mushafLetters, () => mushafLetters.update((v) => !v))}
        {:else if !$wordProfile}
            {@render switchRow(t.letters, $showLetters, toggleLetters)}
            {@render switchRow(t.phonemes, $showPhonemes, togglePhonemes)}
            {@render switchRow(t.wipe, $highlightWipe, toggleWipe)}
            {@render navRow(t.tajweedRules, '', () => (panel = 'tajweed'))}
        {/if}
        <div class="sub">
            <span class="sub-label">{t.highlight}</span>
            <HighlightColorPicker inline />
        </div>
    </section>

    {#if $mushafActive}
        <section class="sheet-section" aria-label={t.mushafSettings}>
            <h3 class="sheet-label">{t.mushafSettings}</h3>
            <div class="mushaf-settings"><MushafSettings /></div>
        </section>
    {:else if $recitationAvailable}
        <section class="sheet-section" aria-label={t.line}>
            <h3 class="sheet-label">{t.line}</h3>
            {@render switchRow(t.showLine, $recitationOpen, () => recitationOpen.update((v) => !v))}
            {#if $recitationOpen}
                {#if !$wordProfile}
                    {@render switchRow(t.letterByLetter, config.granularity === 'char', toggleGranularity)}
                {/if}
                <button type="button" class="sheet-row" onclick={cycleUpcoming}>
                    <span class="row-label">{t.upcoming}</span>
                    <span class="row-value">{t.upcomingState}</span>
                </button>
                <div class="sheet-row">
                    <span class="row-label">{t.textSize}</span>
                    <span class="stepper">
                        <PhoneIconButton label={t.smaller} disabled={config.fontSizePx <= SIZE_MIN} onclick={sizeDown}>
                            <MobileIcon name="minus" />
                        </PhoneIconButton>
                        <PhoneIconButton label={t.larger} disabled={config.fontSizePx >= SIZE_MAX} onclick={sizeUp}>
                            <MobileIcon name="plus" />
                        </PhoneIconButton>
                    </span>
                </div>
            {/if}
        </section>
    {/if}

    <section class="sheet-section" aria-label={t.playback}>
        <h3 class="sheet-label">{t.playback}</h3>
        {#if !$mushafActive}
            {@render switchRow(t.loop, $loopTarget !== null, then(toggleLoop))}
            {@render navRow(t.juz, t.juzValue, () => (panel = 'juz'))}
        {/if}
        <button type="button" class="sheet-row" disabled={!canDownload} onclick={then(download)}>
            <span class="row-label">{t.download}</span>
        </button>
    </section>

    {#if hafs && slug}
        <section class="sheet-section" aria-label={t.reciter}>
            <h3 class="sheet-label">{t.reciter}</h3>
            {@render navRow(t.readings, '', () => (panel = 'readings'))}
        </section>
    {/if}
</PhoneSheet>

<PhoneSheet open={panel === 'juz'} title={t.juz} onClose={() => (panel = 'more')}>
    <div class="juz-body"><JuzPicker inline /></div>
</PhoneSheet>

<Modal open={panel === 'tajweed'} title={t.tajweedRules} backOnPhone on:close={() => (panel = 'more')}>
    <TajweedSettingsPanel />
</Modal>

<Modal open={panel === 'readings' && hafs && !!slug} title={t.readings} backOnPhone on:close={() => (panel = 'more')}>
    <div class="readings-body"><ReadingProfile {slug} onjump={close} /></div>
</Modal>

<style>
    .row-value {
        color: var(--text-muted);
        font-size: var(--fs-meta);
    }
    .chev {
        color: var(--text-faint);
        font-size: 1.2rem;
        line-height: 1;
    }
    :global([dir='rtl']) .chev { transform: scaleX(-1); }
    .stepper {
        display: inline-flex;
        gap: var(--s-2);
    }
    .sub {
        display: flex;
        flex-direction: column;
        gap: var(--s-2);
        padding: var(--s-2) 4px var(--s-1);
    }
    .sub-label {
        font-size: 0.95rem;
        color: var(--text-primary);
    }
    .mushaf-settings,
    .juz-body {
        padding: var(--s-1) 0 var(--s-2);
    }
    /* Readings fill the full-screen modal: the panel drops its own card
       chrome and title (the modal header carries it). */
    .readings-body {
        display: flex;
        min-height: 60dvh;
    }
    .readings-body :global(.rp) {
        width: 100%;
        background: transparent;
        border: 0;
        border-radius: 0;
        box-shadow: none;
    }
    .readings-body :global(.rp-title) { display: none; }
</style>
