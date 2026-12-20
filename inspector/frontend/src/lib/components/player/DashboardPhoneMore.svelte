<script lang="ts">
    /**
     * Dashboard phone player — the ⋯ button and its sheet: Open in Timestamps
     * (a published recitation — the Timestamps tab continues the same
     * playback), the reading-line settings (while the line shows), the
     * highlight colour, speed (when the reciter's name needs the room in the
     * one-row player) and download. Everything else stays on the Timestamps tab.
     */
    import { i18n } from '../../i18n/locale.svelte';
    import * as m from '../../paraglide/messages';
    import { recitationAvailable } from '../../recitation-animation/recitation-settings';
    import { setActiveTab } from '../../utils/active-tab';
    import { TAB_NAMES } from '../../utils/constants';
    import MobileIcon from '../mobile/MobileIcon.svelte';
    import PhoneIconButton from '../mobile/PhoneIconButton.svelte';
    import PhoneSheet from '../mobile/PhoneSheet.svelte';
    import HighlightColorPicker from './HighlightColorPicker.svelte';
    import ReadingLineSettings from './ReadingLineSettings.svelte';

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

    let open = $state(false);

    const t = $derived((i18n.locale, {
        more: m.common_player_more_title(),
        highlight: m.common_player_highlight_colour_label(),
        playback: m.common_player_section_playback(),
        download: m.common_player_download_label(),
        openTs: m.common_player_open_in_timestamps(),
        speed: m.common_player_speed_title(),
    }));

    function onDownload(): void {
        download();
        open = false;
    }
    function openTimestamps(): void {
        open = false;
        setActiveTab(TAB_NAMES.TIMESTAMPS);
    }
</script>

<PhoneIconButton label={t.more} onclick={() => (open = true)}>
    <MobileIcon name="more" />
</PhoneIconButton>

<PhoneSheet {open} title={t.more} onClose={() => (open = false)}>
    {#if $recitationAvailable}
        <section class="sheet-section">
            <button type="button" class="sheet-row" onclick={openTimestamps}>
                <span class="flip" aria-hidden="true"><MobileIcon name="goto" size={18} /></span>
                <span class="row-label">{t.openTs}</span>
            </button>
        </section>
        <ReadingLineSettings>
            <div class="sheet-sub">
                <span class="sheet-sub-label">{t.highlight}</span>
                <HighlightColorPicker inline />
            </div>
        </ReadingLineSettings>
    {/if}
    <section class="sheet-section" aria-label={t.playback}>
        <h3 class="sheet-label">{t.playback}</h3>
        {#if speedInMore}
            <button type="button" class="sheet-row" onclick={cycleSpeed}>
                <span class="row-label">{t.speed}</span>
                <span class="row-value" dir="ltr">{speedLabel}</span>
            </button>
        {/if}
        <button type="button" class="sheet-row" disabled={!canDownload} onclick={onDownload}>
            <span class="row-label">{t.download}</span>
        </button>
    </section>
</PhoneSheet>

<style>
    .flip { display: grid; }
    :global([dir='rtl']) .flip { transform: scaleX(-1); }
</style>
