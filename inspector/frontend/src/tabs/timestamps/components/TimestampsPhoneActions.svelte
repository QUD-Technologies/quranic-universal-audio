<script lang="ts">
    /**
     * Timestamps phone player — the one tab action left in the row: the Mushaf
     * view switch (Hafs only). Shuffle, Repeat and full screen live in ⋯
     * (`TimestampsPhoneMore`), so the reciter keeps the room.
     */
    import { i18n } from '../../../lib/i18n/locale.svelte';
    import * as m from '../../../lib/paraglide/messages';
    import MobileIcon from '../../../lib/components/mobile/MobileIcon.svelte';
    import PhoneIconButton from '../../../lib/components/mobile/PhoneIconButton.svelte';
    import { toggleMushafView } from '../mushaf/view-toggle';
    import { mushafActive, mushafAvailable } from '../stores/mushaf';

    const label = $derived((i18n.locale, $mushafActive ? m.ts_mushaf_toggle_off_title() : m.ts_mushaf_toggle_on_title()));
</script>

{#if $mushafAvailable}
    <PhoneIconButton {label} pressed={$mushafActive} onclick={toggleMushafView}>
        <MobileIcon name="mushaf" size={22} />
    </PhoneIconButton>
{/if}
