<script lang="ts">
    /**
     * The reading-line section of a phone ⋯ sheet — what NowReciting's own
     * control row holds on desktop: letter-by-letter (only when the timings
     * carry letters), upcoming text, text size. Collapsing stays on the line's
     * own chip, so the rows show only while the line is open. `children`
     * appends extra rows (the Dashboard puts the highlight colour here).
     * Shared by the Timestamps and Dashboard sheets; renders inside a PhoneSheet.
     */
    import type { Snippet } from 'svelte';

    import { i18n } from '../../i18n/locale.svelte';
    import * as m from '../../paraglide/messages';
    import {
        cycleUpcoming,
        eyeIconName,
        recitationCharsAvailable,
        recitationConfigStore,
        recitationOpen,
        SIZE_MAX,
        SIZE_MIN,
        sizeDown,
        sizeUp,
        toggleGranularity,
    } from '../../recitation-animation/recitation-settings';
    import MobileIcon from '../mobile/MobileIcon.svelte';
    import PhoneIconButton from '../mobile/PhoneIconButton.svelte';
    import SheetSwitch from '../mobile/SheetSwitch.svelte';

    let { children }: { children?: Snippet } = $props();

    const config = $derived($recitationConfigStore);
    const t = $derived((i18n.locale, {
        line: m.common_player_section_line(),
        letterByLetter: m.common_player_granularity_char_title(),
        upcoming: m.common_player_upcoming(),
        textSize: m.common_player_text_size_group(),
        smaller: m.common_player_size_down_label(),
        larger: m.common_player_size_up_label(),
        upcomingState: {
            'eye-full': m.common_player_upcoming_state_full(),
            'eye-dim': m.common_player_upcoming_state_dim(),
            'eye-hidden': m.common_player_upcoming_state_hidden(),
        }[eyeIconName(config)],
    }));
</script>

{#if $recitationOpen || children}
    <section class="sheet-section" aria-label={t.line}>
        <h3 class="sheet-label">{t.line}</h3>
        {#if $recitationOpen}
            {#if $recitationCharsAvailable}
                <SheetSwitch label={t.letterByLetter} on={config.granularity === 'char'} onToggle={toggleGranularity} />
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
        {@render children?.()}
    </section>
{/if}

<style>
    .stepper {
        display: inline-flex;
        gap: var(--s-2);
    }
</style>
