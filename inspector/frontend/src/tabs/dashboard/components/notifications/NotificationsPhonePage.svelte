<script lang="ts">
    /**
     * NotificationsPhonePage — the phone's full-screen notifications page,
     * opened from the catalog bar's bell.
     *
     * Two switchable lists instead of one merged column: **Yours** (personal
     * notifications, with Active / Archive) and **Updates** (owner
     * announcements). Email notification settings sit behind the ✉ in the
     * header. Signed-out visitors only have Updates, so no tabs are shown.
     */
    import Modal from '../../../../lib/components/Modal.svelte';
    import MobileIcon from '../../../../lib/components/mobile/MobileIcon.svelte';
    import Segmented from '../../../../lib/components/Segmented.svelte';
    import { localizeDigits } from '../../../../lib/i18n/format';
    import * as m from '../../../../lib/paraglide/messages';
    import { notifications } from '../../stores/notifications.svelte';
    import type { RailCard } from './notification-cards';
    import NotificationCards from './NotificationCards.svelte';

    let {
        open,
        signedIn,
        canEmail,
        updates,
        yours,
        archived,
        updatesUnread,
        onEmail,
        onClose,
    }: {
        open: boolean;
        signedIn: boolean;
        canEmail: boolean;
        updates: RailCard[];
        yours: RailCard[];
        archived: RailCard[];
        updatesUnread: number;
        onEmail: () => void;
        onClose: () => void;
    } = $props();

    // Land on whichever list has something new; Yours otherwise. The rail
    // marks fresh personal cards a beat after the page opens, so the landing
    // tab follows the data until the user picks a tab themselves.
    let tab = $state<'yours' | 'updates'>('yours');
    let picked = $state(false);
    $effect(() => {
        if (!open) {
            picked = false;
            return;
        }
        if (picked) return;
        tab = !signedIn || (updatesUnread > 0 && !yours.some((c) => c.unseen)) ? 'updates' : 'yours';
    });

    function withCount(label: string, n: number): string {
        return n > 0 ? `${label} · ${localizeDigits(String(n))}` : label;
    }

    const tabs = $derived([
        { value: 'yours', label: withCount(m.dashboard_phone_notifs_tab_yours(), yours.filter((c) => c.unseen).length) },
        { value: 'updates', label: withCount(m.dashboard_phone_notifs_tab_updates(), updatesUnread) },
    ]);
    const views = $derived([
        { value: 'active', label: m.dashboard_notifs_view_active() },
        { value: 'archive', label: m.dashboard_notifs_view_archive() },
    ]);

    const showingYours = $derived(signedIn && tab === 'yours');
    const cards = $derived(
        showingYours ? (notifications.view === 'archive' ? archived : yours) : updates,
    );
    const emptyText = $derived(
        !showingYours
            ? m.dashboard_phone_notifs_updates_empty()
            : notifications.view === 'archive'
              ? m.dashboard_notifs_archive_empty()
              : m.dashboard_notifs_empty(),
    );
</script>

<Modal {open} backOnPhone title={m.dashboard_phone_notifs_open()} on:close={onClose}>
    <div slot="header" class="np-head">
        <h2 class="np-title">{m.dashboard_phone_notifs_open()}</h2>
        {#if canEmail}
            <button type="button" class="np-email" aria-label={m.dashboard_notifs_email_button_title()}
                title={m.dashboard_notifs_email_button_title()} onclick={onEmail}>
                <MobileIcon name="mail" size={22} />
            </button>
        {/if}
    </div>

    {#if signedIn}
        <div class="np-controls">
            <Segmented options={tabs} value={tab} ariaLabel={m.dashboard_notifs_view_aria()}
                onchange={(v) => {
                    picked = true;
                    tab = v as 'yours' | 'updates';
                }} />
            {#if tab === 'yours'}
                <Segmented options={views} value={notifications.view} ariaLabel={m.dashboard_notifs_view_aria()}
                    onchange={(v) => notifications.setView(v as 'active' | 'archive')} />
            {/if}
        </div>
    {/if}

    <div class="np-list">
        {#if showingYours && notifications.error}
            <p class="np-state error">{notifications.error}</p>
        {:else if showingYours && notifications.loading && cards.length === 0}
            <p class="np-state">{m.common_state_loading()}</p>
        {:else if cards.length === 0}
            <p class="np-state">{emptyText}</p>
        {:else}
            <NotificationCards {cards} phone onNavigate={onClose} />
        {/if}
    </div>
</Modal>

<style>
    .np-head {
        display: flex;
        flex: 1;
        align-items: center;
        justify-content: space-between;
        min-width: 0;
    }
    .np-title {
        margin: 0;
        font-size: var(--fs-h3);
        font-weight: 500;
        color: var(--text-primary);
    }
    .np-email {
        display: grid;
        place-items: center;
        width: 44px;
        height: 44px;
        padding: 0;
        color: var(--text-secondary);
        background: transparent;
        border: none;
        border-radius: var(--r-2);
        cursor: pointer;
    }
    .np-email:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: -2px;
    }
    /* Both switches on one row; they wrap only when a locale makes them too
       wide for the screen. */
    .np-controls {
        position: sticky;
        top: 0;
        z-index: 1;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--s-2);
        padding: var(--s-2) var(--s-4);
        background: var(--canvas);
        border-bottom: 1px solid var(--border-quiet);
    }
    .np-controls :global(.seg-btn) {
        min-height: 40px;
        padding-inline: 12px;
        font-size: var(--fs-body);
    }
    .np-list {
        padding: 0 var(--s-4) var(--s-4);
    }
    .np-state {
        margin: 0;
        padding: var(--s-8) 0;
        text-align: center;
        color: var(--text-muted);
        font-size: var(--fs-body);
    }
    .np-state.error {
        color: var(--state-error-fg);
    }
</style>
