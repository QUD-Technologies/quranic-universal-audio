<script lang="ts">
    /**
     * NotificationCards — one list of notification/announcement cards, used by
     * the desktop rail and the phone notifications page.
     *
     * Desktop: small icon buttons (open ↗, dismiss / restore). Phone: the whole
     * card opens its target (no separate open button) and the dismiss/restore
     * button is a 44px target.
     */
    import MobileIcon from '../../../../lib/components/mobile/MobileIcon.svelte';
    import * as m from '../../../../lib/paraglide/messages';
    import { relativeTime } from '../../../../lib/utils/relative-time';
    import type { RailCard } from './notification-cards';

    let {
        cards,
        phone = false,
        onNavigate,
    }: {
        cards: RailCard[];
        phone?: boolean;
        /** Called after a card's target opens (the phone page closes itself). */
        onNavigate?: () => void;
    } = $props();

    function go(c: RailCard): void {
        if (!c.nav) return;
        c.nav.go();
        onNavigate?.();
    }

    function actionLabel(c: RailCard): string {
        return c.action.kind === 'restore' ? m.dashboard_notifs_restore_title() : m.common_action_dismiss();
    }
</script>

<ol class="list" class:phone>
    {#each cards as c (c.key)}
        <li class="item" class:unseen={c.unseen} class:linked={phone && !!c.nav}>
            {#if phone && c.nav}
                <button type="button" class="body-wrap as-link" onclick={() => go(c)}>
                    {@render cardText(c)}
                </button>
            {:else}
                <div class="body-wrap">{@render cardText(c)}</div>
            {/if}
            <div class="actions">
                {#if c.nav && !phone}
                    <button class="act" type="button" aria-label={c.nav.label} title={c.nav.label} onclick={() => go(c)}>
                        <MobileIcon name="goto" size={14} />
                    </button>
                {/if}
                <button class="act" type="button" aria-label={actionLabel(c)} title={actionLabel(c)} onclick={c.action.run}>
                    <MobileIcon name={c.action.kind === 'restore' ? 'history' : 'close'} size={phone ? 20 : 14} />
                </button>
            </div>
        </li>
    {/each}
</ol>

{#snippet cardText(c: RailCard)}
    <span class="title">{c.title}{#if c.badge}<span class="kind">{c.badge}</span>{/if}</span>
    {#if c.body}
        <!-- Server text may be in another script: let it pick its own direction. -->
        <span class="body" dir="auto">{c.body}</span>
    {/if}
    <span class="meta-line">
        <time class="time" datetime={c.created_at}>{relativeTime(c.created_at)}</time>
        {#if phone && c.nav}
            <span class="goes">{c.nav.label}<MobileIcon name="goto" size={12} /></span>
        {/if}
    </span>
{/snippet}

<style>
    .list {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
    }
    .item {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: var(--s-2);
        padding: var(--s-3) 0;
        border-bottom: 1px solid var(--border-quiet);
        align-items: start;
    }
    .item:last-child { border-bottom: none; }
    .item.unseen .title { font-weight: 600; color: var(--text-primary); }

    .body-wrap {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .as-link {
        padding: 0;
        margin: 0;
        font: inherit;
        text-align: start;
        color: inherit;
        background: transparent;
        border: none;
        cursor: pointer;
    }
    .as-link:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
        border-radius: var(--r-2);
    }
    .title {
        font-size: var(--fs-body);
        color: var(--text-secondary);
        line-height: var(--lh-normal);
    }
    .kind {
        display: inline-block;
        margin-inline-start: 6px;
        font-size: 10px;
        font-weight: 500;
        line-height: 1.4;
        padding: 1px 7px;
        border-radius: 999px;
        background: var(--surface-raised, var(--border-quiet));
        color: var(--text-muted);
        vertical-align: middle;
        white-space: nowrap;
    }
    .body {
        font-size: var(--fs-meta);
        color: var(--text-muted);
        line-height: var(--lh-normal);
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }
    .time {
        font-size: 10.5px;
        color: var(--text-faint);
        font-variant-numeric: tabular-nums;
    }
    .actions {
        display: flex;
        align-items: center;
        gap: 2px;
    }
    .act {
        display: grid;
        place-items: center;
        background: transparent;
        border: 0;
        color: var(--text-muted);
        padding: 3px;
        cursor: pointer;
        border-radius: var(--r-1, 3px);
        transition: color var(--t-fast), background var(--t-fast);
    }
    .act:hover {
        color: var(--text-primary);
        background: var(--surface-raised, var(--border-quiet));
    }

    /* Phone: bigger type, the card is the link, one 44px action. */
    .phone .item {
        padding: var(--s-3) 0;
        gap: var(--s-1);
    }
    .phone .title { font-size: var(--fs-row); }
    .phone .body { font-size: var(--fs-body); }
    .phone .time { font-size: var(--fs-meta); }
    .phone .act {
        width: 44px;
        height: 44px;
        margin-block: -10px;
        margin-inline-end: -10px;
    }
    /* A linked card names where it goes, in the accent — the cue that the
       whole card is tappable. */
    .meta-line {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 2px var(--s-2);
    }
    .goes {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: var(--fs-meta);
        color: var(--accent);
    }
</style>
