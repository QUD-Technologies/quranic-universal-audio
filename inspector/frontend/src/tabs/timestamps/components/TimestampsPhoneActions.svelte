<script lang="ts">
    /**
     * Timestamps phone player — first-row actions beside the reciter identity.
     * Analysis view: the tri-state shuffle cycle (same tap as the desktop
     * footer) and the Mushaf view switch (Hafs only). The Mushaf view drops
     * shuffle — it reads on in order.
     */
    import { i18n } from '../../../lib/i18n/locale.svelte';
    import * as m from '../../../lib/paraglide/messages';
    import MobileIcon from '../../../lib/components/mobile/MobileIcon.svelte';
    import PhoneIconButton from '../../../lib/components/mobile/PhoneIconButton.svelte';
    import { toggleMushafView } from '../mushaf/view-toggle';
    import { mushafActive, mushafAvailable } from '../stores/mushaf';
    import { shuffleMode, tapShuffle } from '../stores/shuffle';

    const shuffleLabel = $derived(
        (i18n.locale,
        [
            m.ts_footer_shuffle_off_label(),
            m.ts_footer_shuffle_ayah_label(),
            m.ts_footer_shuffle_both_label(),
        ][$shuffleMode]!),
    );
    const mushafLabel = $derived(
        (i18n.locale, $mushafActive ? m.ts_mushaf_toggle_off_title() : m.ts_mushaf_toggle_on_title()),
    );
</script>

{#if !$mushafActive}
    <PhoneIconButton label={shuffleLabel} pressed={$shuffleMode !== 0} onclick={tapShuffle}>
        <img class="shuf" src={$shuffleMode === 2 ? '/icons/reciter_random.svg' : '/icons/reciter.svg'} alt="" />
    </PhoneIconButton>
{/if}
{#if $mushafAvailable}
    <PhoneIconButton label={mushafLabel} pressed={$mushafActive} onclick={toggleMushafView}>
        <MobileIcon name="mushaf" size={22} />
    </PhoneIconButton>
{/if}

<style>
    /* White monochrome glyphs (built for the dark button) — invert on light. */
    :global(html[data-theme='light']) .shuf { filter: invert(1); }
</style>
