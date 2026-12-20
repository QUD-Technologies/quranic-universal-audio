<script lang="ts">
    /**
     * Timestamps phone player — the tab actions left in the row: the Mushaf
     * view switch (Hafs only) and, in the Mushaf view, full screen while the
     * row has room for it (`player-fit.ts` drops it first; it is in ⋯ then).
     * Shuffle and Repeat live in ⋯ (`TimestampsPhoneMore`).
     */
    import { i18n } from '../../../lib/i18n/locale.svelte';
    import * as m from '../../../lib/paraglide/messages';
    import MobileIcon from '../../../lib/components/mobile/MobileIcon.svelte';
    import PhoneIconButton from '../../../lib/components/mobile/PhoneIconButton.svelte';
    import { playerFit, playerOptionalWanted } from '../../../lib/stores/player-fit';
    import { mushafFullscreen } from '../mushaf/fullscreen.svelte';
    import { toggleMushafView } from '../mushaf/view-toggle';
    import { mushafActive, mushafAvailable } from '../stores/mushaf';

    const label = $derived((i18n.locale, $mushafActive ? m.ts_mushaf_toggle_off_title() : m.ts_mushaf_toggle_on_title()));
    const fullLabel = $derived((i18n.locale, mushafFullscreen.on ? m.ts_phone_fullscreen_exit() : m.ts_phone_fullscreen_enter()));
    const offerFull = $derived($mushafAvailable && $mushafActive);

    $effect(() => {
        playerOptionalWanted.set(offerFull);
        return () => playerOptionalWanted.set(false);
    });
</script>

{#if $mushafAvailable}
    <PhoneIconButton {label} pressed={$mushafActive} onclick={toggleMushafView}>
        <MobileIcon name="mushaf" size={22} />
    </PhoneIconButton>
{/if}
{#if offerFull && $playerFit.optionalInRow}
    <PhoneIconButton label={fullLabel} pressed={mushafFullscreen.on} optional onclick={() => mushafFullscreen.toggle()}>
        <MobileIcon name={mushafFullscreen.on ? 'fullscreen-exit' : 'fullscreen'} size={20} />
    </PhoneIconButton>
{/if}
