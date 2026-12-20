<script lang="ts">
    /** Admin dashboard modal: wide Modal shell + top tab strip. The Permissions
     * tab is owner-only — maintainers don't see it at all (the
     * ``manage_permissions`` capability is owner-only fixed). */
    import Modal from '../../../../lib/components/Modal.svelte';
    import { can } from '../../../../lib/stores/capabilities';
    import { isOwner } from '../../../../lib/stores/current-user';
    import { isPhone } from '../../../../lib/stores/viewport';
    import { adminDashboard, type AdminTab } from '../../stores/admin-dashboard.svelte';
    import AnnouncementsCompartment from './AnnouncementsCompartment.svelte';
    import JobsCompartment from './jobs/JobsCompartment.svelte';
    import PermissionsCompartment from './PermissionsCompartment.svelte';
    import ReleasesCompartment from './releases/ReleasesCompartment.svelte';
    import RequestsCompartment from './RequestsCompartment.svelte';
    import ReviewsCompartment from './reviews/ReviewsCompartment.svelte';
    import UsersCompartment from './UsersCompartment.svelte';

    type TabDef = {
        id: AdminTab;
        label: string;
        enabled: boolean;
        ownerOnly?: boolean;
        cap?: string;
    };

    const ALL_TABS: TabDef[] = [
        { id: 'users', label: 'Users', enabled: true },
        { id: 'requests', label: 'Requests', enabled: true },
        { id: 'reviews', label: 'Reviews', enabled: true },
        { id: 'releases', label: 'Releases', enabled: true },
        { id: 'jobs', label: 'Jobs', enabled: true },
        { id: 'announcements', label: 'Announcements', enabled: true, cap: 'announcements.send' },
        { id: 'permissions', label: 'Permissions', enabled: true, ownerOnly: true },
    ];

    /** Phones carry the people + triage compartments; the rest need a computer. */
    const PHONE_TABS: ReadonlySet<AdminTab> = new Set(['users', 'requests', 'reviews', 'releases']);

    // Capability-gated tab (owner-only by default, but owner-toggleable to
    // maintainers from the Permissions tab — so gate on the capability, not the tier).
    const canAnnounce = can('announcements.send');

    // Owner-only / capability-gated tabs vanish entirely when not eligible
    // (not a disabled stub).
    const allowed = $derived(
        ALL_TABS.filter((t) => {
            if (t.ownerOnly) return $isOwner;
            if (t.cap === 'announcements.send') return $canAnnounce;
            return true;
        }),
    );
    const tabs = $derived($isPhone ? allowed.filter((t) => PHONE_TABS.has(t.id)) : allowed);
    // A desktop-only tab shows Requests on a phone without forgetting the
    // choice, so widening back restores it.
    const shownTab = $derived(
        tabs.some((t) => t.id === adminDashboard.activeTab) ? adminDashboard.activeTab : 'requests',
    );

    // If the permitted tab set changes out from under the active tab (e.g. a
    // live owner→maintainer demotion with the modal open), snap back to Users.
    $effect(() => {
        if (!allowed.some((t) => t.id === adminDashboard.activeTab)) adminDashboard.setTab('users');
    });
</script>

{#snippet tabStrip()}
    <nav class="am-tabs">
        {#each tabs as t (t.id)}
            <button
                class="am-tab"
                class:active={shownTab === t.id}
                class:disabled={!t.enabled}
                disabled={!t.enabled}
                onclick={() => adminDashboard.setTab(t.id)}
            >
                {t.label}
            </button>
        {/each}
    </nav>
{/snippet}

<Modal
    open={adminDashboard.open}
    size="wide"
    backOnPhone
    title="Admin dashboard"
    on:close={() => adminDashboard.close()}
>
    <div slot="header" class="am-head">
        <h2 class="am-title">Admin dashboard</h2>
        {#if !$isPhone}
            {@render tabStrip()}
        {/if}
    </div>

    <!-- Phone: the phone compartments as one full-width switch above the
         content (no tab strip in the header to scroll). -->
    <div class="am-body" class:phone={$isPhone}>
        {#if $isPhone}
            <div class="am-phone-tabs">{@render tabStrip()}</div>
        {/if}
        <div class="am-content">
            {#if shownTab === 'users'}
                <UsersCompartment />
            {:else if shownTab === 'requests'}
                <RequestsCompartment />
            {:else if shownTab === 'reviews'}
                <ReviewsCompartment />
            {:else if shownTab === 'releases'}
                <ReleasesCompartment />
            {:else if shownTab === 'jobs'}
                <JobsCompartment />
            {:else if shownTab === 'announcements' && $canAnnounce}
                <AnnouncementsCompartment />
            {:else if shownTab === 'permissions' && $isOwner}
                <PermissionsCompartment />
            {/if}
        </div>
    </div>
</Modal>

<style>
    .am-head { display: flex; align-items: center; gap: var(--s-6); flex: 1; min-width: 0; }
    .am-title { font-size: var(--fs-h3); font-weight: 500; color: var(--text-primary); margin: 0; white-space: nowrap; }
    .am-tabs { display: flex; align-items: stretch; gap: var(--s-1); height: 32px; }
    .am-tab {
        position: relative;
        display: inline-flex; align-items: center;
        padding: 0 var(--s-3);
        background: transparent; border: 0;
        color: var(--text-muted); font-size: var(--fs-body);
        cursor: pointer; white-space: nowrap;
        transition: color var(--t-fast);
    }
    .am-tab:hover:not(.disabled):not(.active) { color: var(--text-secondary); }
    .am-tab.active { color: var(--text-primary); }
    .am-tab.active::after {
        content: ''; position: absolute; left: var(--s-3); right: var(--s-3); bottom: -2px;
        height: 2px; background: var(--accent); border-radius: 2px 2px 0 0;
    }
    .am-tab.disabled { color: var(--text-faint); cursor: not-allowed; }

    /* Desktop: the compartment fills the body as before. */
    .am-body:not(.phone),
    .am-body:not(.phone) .am-content { display: contents; }
    /* Phone: switch pinned on top; the content below is the one scroller
       (compartments drop their inner scroll areas on phones). */
    .am-body.phone {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }
    .am-body.phone .am-content {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
    }
    .am-phone-tabs {
        flex: none;
        padding: var(--s-2) var(--s-3);
        border-bottom: 1px solid var(--border-quiet);
    }
    .am-phone-tabs .am-tabs {
        height: 44px;
        gap: 0;
        padding: 2px;
        background: var(--panel);
        border-radius: var(--r-2);
    }
    .am-phone-tabs .am-tab {
        flex: 1;
        justify-content: center;
        border-radius: var(--r-1);
    }
    .am-phone-tabs .am-tab.active {
        background: var(--canvas);
        box-shadow: 0 0 0 1px var(--border-default);
    }
    .am-phone-tabs .am-tab.active::after { display: none; }
</style>
