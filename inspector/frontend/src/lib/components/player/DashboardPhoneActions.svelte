<script lang="ts">
    /**
     * Dashboard phone player — first-row action. A published recitation (the
     * filmstrip is showing) gets an "Open in Timestamps" icon; the Timestamps
     * tab continues the same playback (its continuity path keeps the shared
     * player's reciter + chapter).
     */
    import { i18n } from '$lib/i18n/locale.svelte';
    import * as m from '$lib/paraglide/messages';

    import { recitationAvailable } from '../../recitation-animation/recitation-settings';
    import { setActiveTab } from '../../utils/active-tab';
    import { TAB_NAMES } from '../../utils/constants';
    import MobileIcon from '../mobile/MobileIcon.svelte';
    import PhoneIconButton from '../mobile/PhoneIconButton.svelte';

    const label = $derived((i18n.locale, m.common_player_open_in_timestamps()));
</script>

{#if $recitationAvailable}
    <PhoneIconButton {label} onclick={() => setActiveTab(TAB_NAMES.TIMESTAMPS)}>
        <span class="flip"><MobileIcon name="goto" /></span>
    </PhoneIconButton>
{/if}

<style>
    :global([dir='rtl']) .flip { display: block; transform: scaleX(-1); }
</style>
