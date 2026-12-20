<script lang="ts">
    /**
     * CatalogPhoneBar — the Dashboard's one chrome row on phones.
     *
     * Left: how many reciters the list holds (accented "N of M" while a search
     * or filter narrows it). Right: one row of 40px icons — search & filter,
     * notifications, about, submit a recitation, admin dashboard. Each opens
     * a full-screen page; the desktop toolbar, filter rail and right column
     * are not shown on phones.
     */
    import { localizeDigits } from '../../../../lib/i18n/format';
    import { i18n } from '../../../../lib/i18n/locale.svelte';
    import * as m from '../../../../lib/paraglide/messages';
    import MobileIcon, { type MobileIconName } from '../../../../lib/components/mobile/MobileIcon.svelte';
    import { can } from '../../../../lib/stores/capabilities';
    import { currentUser, isAdmin, isSignedIn } from '../../../../lib/stores/current-user';
    import { openInfoModal } from '../../../../lib/stores/info-modal';
    import { adminDashboard } from '../../stores/admin-dashboard.svelte';
    import { announcements } from '../../stores/announcements.svelte';
    import { notifications } from '../../stores/notifications.svelte';
    import { notificationsVisible, phonePanels } from '../../stores/phone-panels.svelte';
    import { openSubmitWizard } from '../../stores/submit-wizard';

    let {
        count,
        total,
        activeControls,
        onSearch,
    }: {
        /** Reciters the list shows now. */
        count: number;
        /** Reciters in the whole catalog. */
        total: number;
        /** Active search + facet selections (the search icon's badge). */
        activeControls: number;
        onSearch: () => void;
    } = $props();

    const canEmail = can('notify.email_subscriptions');
    const showNotifs = $derived(
        notificationsVisible(isSignedIn($currentUser), announcements.active.length, $canEmail),
    );
    // `unopened`, not `unread`: every poll marks the list seen server-side, so
    // only a client-side count survives until the phone page is opened.
    const unread = $derived(announcements.unviewed + notifications.unopened);
    const filtered = $derived(count !== total);

    const label = $derived((i18n.locale, filtered
        ? localizeDigits(m.dashboard_phone_count_filtered({ count: String(count), total: String(total) }))
        : localizeDigits(m.dashboard_phone_count({ count }))));

    interface BarIcon { key: string; icon: MobileIconName; label: string; badge: number; onClick: () => void; accent?: boolean }

    const icons = $derived.by((): BarIcon[] => {
        void i18n.locale;
        const out: BarIcon[] = [
            { key: 'search', icon: 'search', label: m.dashboard_phone_search_open(), badge: activeControls, onClick: onSearch },
        ];
        if (showNotifs) {
            out.push({ key: 'notifs', icon: 'bell', label: m.dashboard_phone_notifs_open(), badge: unread, onClick: () => (phonePanels.notifs = true) });
        }
        out.push(
            { key: 'about', icon: 'info', label: m.dashboard_catalog_about_aria_label(), badge: 0, onClick: openInfoModal },
            { key: 'submit', icon: 'plus', label: m.dashboard_catalog_submit_recitation_button(), badge: 0, onClick: openSubmitWizard, accent: true },
        );
        if ($isAdmin) {
            out.push({ key: 'admin', icon: 'grid', label: m.dashboard_admin_dashboard_button(), badge: 0, onClick: () => adminDashboard.openModal() });
        }
        return out;
    });
</script>

<div class="cpb">
    <p class="cpb-count" class:filtered aria-live="polite">{label}</p>
    <div class="cpb-icons">
        {#each icons as ic (ic.key)}
            <button type="button" class="cpb-btn cpb-{ic.key}" class:accent={ic.accent}
                aria-label={ic.label} title={ic.label} onclick={ic.onClick}>
                <MobileIcon name={ic.icon} size={22} />
                {#if ic.badge > 0}
                    <span class="cpb-badge" aria-hidden="true">{localizeDigits(String(Math.min(ic.badge, 99)))}</span>
                {/if}
            </button>
        {/each}
    </div>
</div>

<style>
    .cpb {
        display: flex;
        align-items: center;
        gap: var(--s-2);
        min-height: 48px;
        padding-block: 2px;
        border-bottom: 1px solid var(--border-quiet);
    }
    .cpb-count {
        flex: 1;
        min-width: 0;
        margin: 0;
        font-size: var(--fs-meta);
        line-height: 1.3;
        color: var(--text-muted);
        font-variant-numeric: tabular-nums;
    }
    .cpb-count.filtered {
        color: var(--accent);
    }
    .cpb-icons {
        display: flex;
        align-items: center;
        gap: 4px;
        flex: none;
    }
    .cpb-btn {
        position: relative;
        display: grid;
        place-items: center;
        width: 40px;
        height: 40px;
        padding: 0;
        color: var(--text-secondary);
        background: transparent;
        border: none;
        border-radius: var(--r-2);
        cursor: pointer;
        transition: color var(--t-fast), background var(--t-fast);
    }
    .cpb-btn:active {
        background: var(--panel);
    }
    .cpb-btn:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: -2px;
    }
    .cpb-btn.accent {
        color: var(--accent);
    }
    .cpb-badge {
        position: absolute;
        top: 3px;
        inset-inline-end: 2px;
        min-width: 16px;
        height: 16px;
        padding: 0 4px;
        border-radius: 8px;
        font: 600 10px/16px var(--font-mono, ui-monospace, monospace);
        text-align: center;
        color: var(--accent-fg);
        background: var(--accent);
        font-variant-numeric: tabular-nums;
    }
</style>
