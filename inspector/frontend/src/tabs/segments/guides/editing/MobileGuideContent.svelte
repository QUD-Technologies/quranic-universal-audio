<script lang="ts">
    /**
     * Phone controls guide (`mobile_controls`). Required once before a first
     * phone edit, even for reviewers who read every desktop guide: it maps the
     * desktop actions onto the phone's touch controls. Strings come from the
     * segments message catalogue, so one component serves every locale.
     */
    import { i18n } from '../../../../lib/i18n/locale.svelte';
    import * as m from '../../../../lib/paraglide/messages';
    import MobileIcon, { type MobileIconName } from '../../../../lib/components/mobile/MobileIcon.svelte';

    interface IconRow {
        icon: MobileIconName;
        label: string;
    }

    const t = $derived((i18n.locale, {
        intro: m.segments_mguide_intro(),
        cardsTitle: m.segments_mguide_cards_title(),
        cardsBody: m.segments_mguide_cards_body(),
        actionsTitle: m.segments_mguide_actions_title(),
        editTitle: m.segments_mguide_edit_title(),
        editBody: m.segments_mguide_edit_body(),
        refTitle: m.segments_mguide_ref_title(),
        refBody: m.segments_mguide_ref_body(),
        catsTitle: m.segments_mguide_cats_title(),
        catsBody: m.segments_mguide_cats_body(),
        footerTitle: m.segments_mguide_footer_title(),
        footerBody: m.segments_mguide_footer_body(),
    }));

    const cardIcons: IconRow[] = $derived((i18n.locale, [
        { icon: 'play', label: m.segments_mguide_icon_play() },
        { icon: 'edit', label: m.segments_mguide_icon_edit() },
        { icon: 'goto', label: m.segments_mguide_icon_goto() },
    ]));

    const actionIcons: IconRow[] = $derived((i18n.locale, [
        { icon: 'adjust', label: m.segments_mguide_icon_adjust() },
        { icon: 'split', label: m.segments_mguide_icon_split() },
        { icon: 'merge', label: m.segments_mguide_icon_merge() },
        { icon: 'delete', label: m.segments_mguide_icon_delete() },
        { icon: 'context', label: m.segments_mguide_icon_context() },
        { icon: 'timing', label: m.segments_mguide_icon_timing() },
        { icon: 'flag', label: m.segments_mguide_icon_flag() },
    ]));
</script>

{#snippet icons(rows: IconRow[])}
    <ul class="mg-icons">
        {#each rows as r (r.icon)}
            <li class="mg-icon-row">
                <span class="mg-icon"><MobileIcon name={r.icon} size={18} /></span>
                <span>{r.label}</span>
            </li>
        {/each}
    </ul>
{/snippet}

<div class="mg">
    <p class="mg-intro">{t.intro}</p>

    <section class="mg-section">
        <h3>{t.cardsTitle}</h3>
        <p>{t.cardsBody}</p>
        {@render icons(cardIcons)}
    </section>

    <section class="mg-section">
        <h3>{t.actionsTitle}</h3>
        {@render icons(actionIcons)}
    </section>

    <section class="mg-section">
        <h3>{t.editTitle}</h3>
        <p>{t.editBody}</p>
    </section>

    <section class="mg-section">
        <h3>{t.refTitle}</h3>
        <p>{t.refBody}</p>
    </section>

    <section class="mg-section">
        <h3>{t.catsTitle}</h3>
        <p>{t.catsBody}</p>
    </section>

    <section class="mg-section">
        <h3>{t.footerTitle}</h3>
        <p>{t.footerBody}</p>
    </section>
</div>

<style>
    .mg {
        display: flex;
        flex-direction: column;
        gap: var(--s-4);
        color: var(--text-secondary);
        font-size: var(--fs-body);
        line-height: var(--lh-normal);
    }
    .mg-intro {
        margin: 0;
        color: var(--text-primary);
    }
    .mg-section {
        display: flex;
        flex-direction: column;
        gap: var(--s-2);
        padding: var(--s-3);
        background: var(--panel);
        border: 1px solid var(--border-default);
        border-radius: var(--r-2);
    }
    .mg-section h3 {
        margin: 0;
        font-size: var(--fs-body);
        font-weight: 600;
        color: var(--text-primary);
    }
    .mg-section p {
        margin: 0;
    }
    .mg-icons {
        display: flex;
        flex-direction: column;
        gap: var(--s-2);
        margin: 0;
        padding: 0;
        list-style: none;
    }
    .mg-icon-row {
        display: flex;
        align-items: center;
        gap: var(--s-3);
    }
    .mg-icon {
        display: grid;
        flex: none;
        place-items: center;
        width: 36px;
        height: 36px;
        color: var(--text-secondary);
        background: var(--panel-2);
        border: 1px solid var(--border-default);
        border-radius: var(--r-2);
    }
</style>
