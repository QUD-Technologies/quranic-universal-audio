<script lang="ts">
    /**
     * Dashboard phone player — the ⋯ button and its sheet: the reading-line
     * settings (while a published recitation shows the line), the highlight
     * colour, and download. Everything else stays on the Timestamps tab.
     */
    import { i18n } from '../../i18n/locale.svelte';
    import * as m from '../../paraglide/messages';
    import { recitationAvailable } from '../../recitation-animation/recitation-settings';
    import MobileIcon from '../mobile/MobileIcon.svelte';
    import PhoneIconButton from '../mobile/PhoneIconButton.svelte';
    import PhoneSheet from '../mobile/PhoneSheet.svelte';
    import HighlightColorPicker from './HighlightColorPicker.svelte';
    import ReadingLineSettings from './ReadingLineSettings.svelte';

    let { download, canDownload }: { download: () => void; canDownload: boolean } = $props();

    let open = $state(false);

    const t = $derived((i18n.locale, {
        more: m.common_player_more_title(),
        highlight: m.common_player_highlight_colour_label(),
        playback: m.common_player_section_playback(),
        download: m.common_player_download_label(),
    }));

    function onDownload(): void {
        download();
        open = false;
    }
</script>

<PhoneIconButton label={t.more} onclick={() => (open = true)}>
    <MobileIcon name="more" />
</PhoneIconButton>

<PhoneSheet {open} title={t.more} onClose={() => (open = false)}>
    {#if $recitationAvailable}
        <ReadingLineSettings>
            <div class="sheet-sub">
                <span class="sheet-sub-label">{t.highlight}</span>
                <HighlightColorPicker inline />
            </div>
        </ReadingLineSettings>
    {/if}
    <section class="sheet-section" aria-label={t.playback}>
        <h3 class="sheet-label">{t.playback}</h3>
        <button type="button" class="sheet-row" disabled={!canDownload} onclick={onDownload}>
            <span class="row-label">{t.download}</span>
        </button>
    </section>
</PhoneSheet>
