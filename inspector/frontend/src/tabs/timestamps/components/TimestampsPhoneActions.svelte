<script lang="ts">
    /**
     * Timestamps phone player — first-row actions beside the reciter identity.
     *
     * Analysis view: the tri-state shuffle cycle (same tap as the desktop
     * footer) and the Mushaf view switch (Hafs only).
     * Mushaf view: Repeat (its panel in a bottom sheet, the current repetition
     * as a badge), full screen, and the view switch. Shuffle drops out — the
     * Mushaf reads on in order.
     */
    import { localizeDigits } from '../../../lib/i18n/format';
    import { i18n } from '../../../lib/i18n/locale.svelte';
    import * as m from '../../../lib/paraglide/messages';
    import MobileIcon from '../../../lib/components/mobile/MobileIcon.svelte';
    import PhoneIconButton from '../../../lib/components/mobile/PhoneIconButton.svelte';
    import PhoneSheet from '../../../lib/components/mobile/PhoneSheet.svelte';
    import { mushafFullscreen } from '../mushaf/fullscreen.svelte';
    import MushafRepeatPanel from '../mushaf/MushafRepeatPanel.svelte';
    import { mushafRepeat } from '../mushaf/repeat.svelte';
    import { toggleMushafView } from '../mushaf/view-toggle';
    import { mushafActive, mushafAvailable } from '../stores/mushaf';
    import { shuffleMode, tapShuffle } from '../stores/shuffle';

    let repeatOpen = $state(false);

    const t = $derived((i18n.locale, {
        shuffle: [
            m.ts_footer_shuffle_off_label(),
            m.ts_footer_shuffle_ayah_label(),
            m.ts_footer_shuffle_both_label(),
        ][$shuffleMode]!,
        mushaf: $mushafActive ? m.ts_mushaf_toggle_off_title() : m.ts_mushaf_toggle_on_title(),
        repeat: m.ts_mushaf_repeat_title(),
        full: mushafFullscreen.on ? m.ts_phone_fullscreen_exit() : m.ts_phone_fullscreen_enter(),
    }));
</script>

{#if $mushafActive}
    <PhoneIconButton label={t.repeat} pressed={mushafRepeat.running} onclick={() => (repeatOpen = true)}>
        <MobileIcon name="repeat" />
        {#if mushafRepeat.at}<span class="badge">{localizeDigits(mushafRepeat.at.n + 1, i18n.locale)}</span>{/if}
    </PhoneIconButton>
    <PhoneIconButton label={t.full} pressed={mushafFullscreen.on} onclick={() => mushafFullscreen.toggle()}>
        <MobileIcon name={mushafFullscreen.on ? 'fullscreen-exit' : 'fullscreen'} />
    </PhoneIconButton>
{:else}
    <PhoneIconButton label={t.shuffle} pressed={$shuffleMode !== 0} onclick={tapShuffle}>
        <img class="shuf" src={$shuffleMode === 2 ? '/icons/reciter_random.svg' : '/icons/reciter.svg'} alt="" />
    </PhoneIconButton>
{/if}
{#if $mushafAvailable}
    <PhoneIconButton label={t.mushaf} pressed={$mushafActive} onclick={toggleMushafView}>
        <MobileIcon name="mushaf" size={22} />
    </PhoneIconButton>
{/if}

<PhoneSheet open={repeatOpen && $mushafActive} title={t.repeat} onClose={() => (repeatOpen = false)}>
    <div class="repeat-body"><MushafRepeatPanel /></div>
</PhoneSheet>

<style>
    /* White monochrome glyphs (built for the dark button) — invert on light. */
    :global(html[data-theme='light']) .shuf { filter: invert(1); }
    .badge {
        position: absolute;
        top: 2px;
        inset-inline-end: 2px;
        min-width: 14px;
        padding: 0 3px;
        font-size: 10px;
        line-height: 14px;
        text-align: center;
        color: var(--accent-fg);
        background: var(--accent);
        border-radius: 7px;
    }
    .repeat-body { padding: 4px 0 8px; }
</style>
