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
     * Reciter (Readings, Hafs). Mushaf view: Repeat and full screen first, then
     * tajweed colours, letter-by-letter read-along, highlight colour, the
     * Mushaf settings, download, Readings. Shuffle (a tap-to-cycle row, same
     * tap as the desktop button) and — when the reciter's name needs the room
     * in the one-row player — speed live under Playback.
     * The juz' grid opens in a second sheet; tajweed rules and Readings open
     * full screen.
     */
    import { localizeDigits } from '../../../lib/i18n/format';
    import { i18n } from '../../../lib/i18n/locale.svelte';
    import * as m from '../../../lib/paraglide/messages';
    import MobileIcon from '../../../lib/components/mobile/MobileIcon.svelte';
    import PhoneIconButton from '../../../lib/components/mobile/PhoneIconButton.svelte';
    import PhoneSheet from '../../../lib/components/mobile/PhoneSheet.svelte';
    import SheetSwitch from '../../../lib/components/mobile/SheetSwitch.svelte';
    import Modal from '../../../lib/components/Modal.svelte';
    import HighlightColorPicker from '../../../lib/components/player/HighlightColorPicker.svelte';
    import ReadingLineSettings from '../../../lib/components/player/ReadingLineSettings.svelte';
    import { recitationAvailable } from '../../../lib/recitation-animation/recitation-settings';
    import { isHafs } from '../../../lib/riwayat';
    import { playerContext } from '../../../lib/stores/player-context';
    import { playerFit } from '../../../lib/stores/player-fit';
    import { mushafFullscreen } from '../mushaf/fullscreen.svelte';
    import MushafRepeatPanel from '../mushaf/MushafRepeatPanel.svelte';
    import { mushafRepeat } from '../mushaf/repeat.svelte';
    import MushafSettings from '../mushaf/MushafSettings.svelte';
    import { highlightWipe, showLetters, showPhonemes, wordProfile } from '../stores/display';
    import { mushafActive, mushafLetters, mushafTajweed } from '../stores/mushaf';
    import { loopTarget } from '../stores/playback';
    import { shuffleMode, tapShuffle } from '../stores/shuffle';
    import { shuffleJuz } from '../stores/shuffle-juz';
    import { resetAllTajweed } from '../stores/tajweed-settings';
    import { toggleLetters, toggleLoop, togglePhonemes, toggleWipe } from '../utils/display-actions';
    import { juzSummary } from '../utils/juz-summary';
    import JuzPicker from './JuzPicker.svelte';
    import ReadingProfile from './ReadingProfile.svelte';
    import TajweedSettingsPanel from './TajweedSettingsPanel.svelte';

    let {
        download,
        canDownload,
        speedInMore = false,
        speedLabel = '',
        cycleSpeed = () => {},
    }: {
        download: () => void;
        canDownload: boolean;
        speedInMore?: boolean;
        speedLabel?: string;
        cycleSpeed?: () => void;
    } = $props();

    type Panel = 'more' | 'juz' | 'tajweed' | 'readings' | 'repeat' | null;
    let panel = $state<Panel>(null);

    const slug = $derived($playerContext.delivery?.slug ?? '');
    const hafs = $derived(isHafs($playerContext.delivery?.riwayah));
    const digits = (n: number): string => localizeDigits(n, i18n.locale);

    const t = $derived((i18n.locale, {
        more: m.common_player_more_title(),
        display: m.ts_phone_section_display(),
        playback: m.common_player_section_playback(),
        reciter: m.ts_phone_section_reciter(),
        letters: m.ts_shortcuts_label_letters(),
        phonemes: m.ts_shortcuts_label_phonemes(),
        wipe: m.ts_phone_wipe(),
        tajweedRules: m.ts_footer_tajweed_settings_title(),
        highlight: m.common_player_highlight_colour_label(),
        letterByLetter: m.common_player_granularity_char_title(),
        loop: m.ts_footer_loop_word_title(),
        juz: m.ts_footer_juz_dialog_label(),
        download: m.common_player_download_label(),
        readings: m.ts_readings_title(),
        mushafTajweed: m.ts_phone_mushaf_tajweed(),
        mushafSettings: m.ts_mushaf_settings_title(),
        reset: m.ts_tajweed_panel_reset_all_button(),
        juzValue: juzSummary($shuffleJuz, digits),
        repeat: m.ts_mushaf_repeat_title(),
        repeatValue: mushafRepeat.at ? digits(mushafRepeat.at.n + 1) : '',
        full: m.ts_phone_fullscreen_enter(),
        speed: m.common_player_speed_title(),
        shuffle: [
            m.ts_footer_shuffle_off_label(),
            m.ts_footer_shuffle_ayah_label(),
            m.ts_footer_shuffle_both_label(),
        ][$shuffleMode]!,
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
    {#if $mushafActive}
        <section class="sheet-section" aria-label={t.repeat}>
            {@render navRow(t.repeat, t.repeatValue, () => (panel = 'repeat'))}
            {#if !$playerFit.optionalInRow}
                <SheetSwitch label={t.full} on={mushafFullscreen.on} onToggle={then(() => mushafFullscreen.toggle())} />
            {/if}
        </section>
    {/if}
    <section class="sheet-section" aria-label={t.display}>
        <h3 class="sheet-label">{t.display}</h3>
        {#if $mushafActive}
            <SheetSwitch label={t.mushafTajweed} on={$mushafTajweed} onToggle={() => mushafTajweed.update((v) => !v)} />
            <SheetSwitch label={t.letterByLetter} on={$mushafLetters} onToggle={() => mushafLetters.update((v) => !v)} />
        {:else if !$wordProfile}
            <SheetSwitch label={t.letters} on={$showLetters} onToggle={toggleLetters} />
            <SheetSwitch label={t.phonemes} on={$showPhonemes} onToggle={togglePhonemes} />
            <SheetSwitch label={t.wipe} on={$highlightWipe} onToggle={toggleWipe} />
            {@render navRow(t.tajweedRules, '', () => (panel = 'tajweed'))}
        {/if}
        <div class="sheet-sub">
            <span class="sheet-sub-label">{t.highlight}</span>
            <HighlightColorPicker inline />
        </div>
    </section>

    {#if $mushafActive}
        <section class="sheet-section" aria-label={t.mushafSettings}>
            <h3 class="sheet-label">{t.mushafSettings}</h3>
            <div class="mushaf-settings"><MushafSettings /></div>
        </section>
    {:else if $recitationAvailable}
        <ReadingLineSettings />
    {/if}

    <section class="sheet-section" aria-label={t.playback}>
        <h3 class="sheet-label">{t.playback}</h3>
        {#if !$mushafActive}
            <!-- Tap cycles off → ayah → reciter + ayah, like the desktop button. -->
            <button type="button" class="sheet-row" onclick={tapShuffle}>
                <span class="row-label">{t.shuffle}</span>
                <span class="shuf-slot" aria-hidden="true">
                    {#if $shuffleMode !== 0}<img class="shuf" src={$shuffleMode === 2 ? '/icons/reciter_random.svg' : '/icons/reciter.svg'} alt="" />{/if}
                </span>
            </button>
        {/if}
        {#if speedInMore}
            <button type="button" class="sheet-row" onclick={cycleSpeed}>
                <span class="row-label">{t.speed}</span>
                <span class="row-value" dir="ltr">{speedLabel}</span>
            </button>
        {/if}
        {#if !$mushafActive}
            <SheetSwitch label={t.loop} on={$loopTarget !== null} onToggle={then(toggleLoop)} />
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

<PhoneSheet open={panel === 'repeat' && $mushafActive} title={t.repeat} onClose={close}>
    <div class="repeat-body"><MushafRepeatPanel /></div>
</PhoneSheet>

<PhoneSheet open={panel === 'juz'} title={t.juz} onClose={() => (panel = 'more')}>
    <div class="juz-body"><JuzPicker inline /></div>
</PhoneSheet>

<Modal open={panel === 'tajweed'} title={t.tajweedRules} backOnPhone on:close={() => (panel = 'more')}>
    <svelte:fragment slot="header">
        <h2 class="tj-title">{t.tajweedRules}</h2>
        <button type="button" class="tj-reset" onclick={() => resetAllTajweed()}>{t.reset}</button>
    </svelte:fragment>
    <TajweedSettingsPanel />
</Modal>

<Modal open={panel === 'readings' && hafs && !!slug} title={t.readings} backOnPhone on:close={() => (panel = 'more')}>
    <div class="readings-body"><ReadingProfile {slug} onjump={close} /></div>
</Modal>

<style>
    /* Shuffle state: no icon (off), reciter (ayah), reciter + dice (both). */
    .shuf-slot {
        flex: none;
        display: grid;
        place-items: center;
        width: 24px;
        height: 24px;
    }
    .shuf { width: 22px; height: 22px; }
    /* White monochrome glyphs (built for the dark button) — invert on light. */
    :global(html[data-theme='light']) .shuf { filter: invert(1); }
    .repeat-body { padding: 4px 0 8px; }
    .chev {
        color: var(--text-faint);
        font-size: 1.2rem;
        line-height: 1;
    }
    :global([dir='rtl']) .chev { transform: scaleX(-1); }
    /* Tajweed modal header: back · title · Reset, one 44px row. */
    .tj-title {
        flex: 1 1 auto;
        margin: 0;
        font-size: var(--fs-h3);
        font-weight: 500;
        color: var(--text-primary);
    }
    .tj-reset {
        flex: none;
        min-height: 44px;
        padding: 0 var(--s-3);
        font-size: var(--fs-body);
        color: var(--text-secondary);
        background: transparent;
        border: 0;
        border-radius: var(--r-2);
        cursor: pointer;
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
    /* Go-to verse chips are tap targets here. */
    .readings-body :global(.rp-ref) { min-height: 40px; padding-inline: var(--s-2); }
</style>
