<script lang="ts">
    import { onMount } from 'svelte';

    import { common_nav_tab_dashboard } from './lib/paraglide/messages/common_nav_tab_dashboard';
    import { common_nav_tab_segments } from './lib/paraglide/messages/common_nav_tab_segments';
    import { common_nav_tab_timestamps } from './lib/paraglide/messages/common_nav_tab_timestamps';
    import { localeStore, tr } from './lib/i18n/locale-store';
    import AuthControls from './lib/components/AuthControls.svelte';
    import BookmarksPanel from './lib/components/BookmarksPanel.svelte';
    import ClaimConfirmModal from './lib/components/ClaimConfirmModal.svelte';
    import EditAffordancePopover from './lib/components/EditAffordancePopover.svelte';
    import ExternalLinks from './lib/components/ExternalLinks.svelte';
    import HeaderPrefs from './lib/components/HeaderPrefs.svelte';
    import MobileIcon, { type MobileIconName } from './lib/components/mobile/MobileIcon.svelte';
    import { headerFit } from './lib/actions/header-fit';
    import { isPhone } from './lib/stores/viewport';
    import InfoModal from './lib/components/info/InfoModal.svelte';
    import LocaleSwitcher from './lib/components/LocaleSwitcher.svelte';
    import BottomPlayer from './lib/components/player/BottomPlayer.svelte';
    import DashboardPhoneMore from './lib/components/player/DashboardPhoneMore.svelte';
    import NowReciting from './lib/components/player/NowReciting.svelte';
    import PlayerMetaChip from './lib/components/player/PlayerMetaChip.svelte';
    import SignInModal from './lib/components/SignInModal.svelte';
    import ThemeToggle from './lib/components/ThemeToggle.svelte';
    import ToastHost from './lib/components/ToastHost.svelte';
    import { dashPort } from './lib/playback/dash-port';
    import { loadCurrentUser } from './lib/stores/current-user';
    import { playerContext } from './lib/stores/player-context';
    import type { PublicDelivery } from './lib/types/generated/schemas';
    import { activeTab as activeTabStore, getActiveTab, setActiveTab } from './lib/utils/active-tab';
    import { consumeSegmentsUrlParam } from './lib/utils/goto-segments';
    import { LS_KEYS, TAB_NAMES } from './lib/utils/constants';
    import DashboardTab from './tabs/dashboard/DashboardTab.svelte';
    import SegmentsTab from './tabs/segments/SegmentsTab.svelte';
    import { segFocus } from './tabs/segments/stores/focus';
    import { segPort } from './tabs/segments/stores/playback';
    import TimestampsFooterAnalysis from './tabs/timestamps/components/TimestampsFooterAnalysis.svelte';
    import TimestampsFooterLeft from './tabs/timestamps/components/TimestampsFooterLeft.svelte';
    import TimestampsFooterOpenSegments from './tabs/timestamps/components/TimestampsFooterOpenSegments.svelte';
    import TimestampsFooterReport from './tabs/timestamps/components/TimestampsFooterReport.svelte';
    import TimestampsPhoneActions from './tabs/timestamps/components/TimestampsPhoneActions.svelte';
    import TimestampsPhoneMore from './tabs/timestamps/components/TimestampsPhoneMore.svelte';
    import TimestampsTab from './tabs/timestamps/TimestampsTab.svelte';

    // `activeTab` follows the shared store so external navigation (e.g. the
    // Bookmarks sidebar calling setActiveTab) switches tabs here too.
    let activeTab = getActiveTab();
    $: activeTab = $activeTabStore;
    // Lazy-mount tabs: defer Timestamps/Segments mount until the user actually
    // visits them. Once visited, the tab stays in the DOM (hidden) so its
    // state (loaded reciter, scroll position, edits) survives tab switches.
    // Dashboard-only visitors avoid the cold-load shard prefetch, segment-peaks
    // POST, quran-refs.json, etc.
    // A tapped tab lights up first and its content swaps in on the next frame,
    // so the tap paints at once even when showing the tab takes a while.
    let pendingTab: string | null = null;
    $: shownTab = pendingTab ?? activeTab;
    /** Phone Segments full screen slides the header up by its own height. */
    $: headerAway = $isPhone && $segFocus && shownTab === TAB_NAMES.SEGMENTS;
    let headerH = 0;
    function pickTab(id: string): void {
        if (id === shownTab) return;
        pendingTab = id;
        requestAnimationFrame(() => setTimeout(() => {
            if (pendingTab !== id) return;
            setActiveTab(id);
            pendingTab = null;
        }));
    }
    let mountedTabs = new Set<string>([activeTab]);
    $: if (activeTab && !mountedTabs.has(activeTab)) {
        mountedTabs = new Set([...mountedTabs, activeTab]);
    }
    // Tab side-effects run on every change — whether triggered by a tab-bar
    // button or external setActiveTab. Persist the choice and pause the ports
    // of the tabs being left (pause is a no-op when nothing's playing).
    $: applyTabSideEffects(activeTab);

    // Localized tab labels. Gating the message reads on `$localeStore` is the
    // legacy Svelte-4 reactivity idiom (mirrors `$: activeTab = $activeTabStore`
    // above): `tr` makes the statement depend on the store so the copy
    // re-evaluates when the locale switches in-place.
    $: dashboardTabLabel = tr($localeStore, common_nav_tab_dashboard());
    $: timestampsTabLabel = tr($localeStore, common_nav_tab_timestamps());
    $: segmentsTabLabel = tr($localeStore, common_nav_tab_segments());
    $: tabs = [
        { id: TAB_NAMES.DASHBOARD, label: dashboardTabLabel, icon: 'grid' },
        { id: TAB_NAMES.TIMESTAMPS, label: timestampsTabLabel, icon: 'timestamps' },
        { id: TAB_NAMES.SEGMENTS, label: segmentsTabLabel, icon: 'segments' },
    ] satisfies { id: string; label: string; icon: MobileIconName }[];

    function applyTabSideEffects(tab: string): void {
        if (!tab) return;
        localStorage.setItem(LS_KEYS.ACTIVE_TAB, tab);
        // The shared shell player (dashPort) now drives BOTH Dashboard and
        // Timestamps, so we deliberately DON'T pause it on a Dashboard↔Timestamps
        // switch — that continuity (audio + animation + waveform cursor) is the
        // whole point. Segments owns its own transport (segPort) and shows its
        // own footer, so we silence + hide the shared player there.
        if (tab === TAB_NAMES.SEGMENTS) dashPort.pause();
        if (tab !== TAB_NAMES.SEGMENTS) segPort.pause();
    }

    function onCombinationSelect(ev: CustomEvent<PublicDelivery>): void {
        const d = ev.detail;
        playerContext.update((s) => ({ ...s, delivery: d, positionMs: 0, isPlaying: true }));
    }

    function cleanupLegacyAudioKeys(): void {
        // Phase 6 removes the Audio tab. Sweep any legacy insp_aud_* keys
        // so they don't linger and confuse future feature work.
        for (let i = localStorage.length - 1; i >= 0; i -= 1) {
            const k = localStorage.key(i);
            if (k && k.startsWith('insp_aud_')) localStorage.removeItem(k);
        }
    }

    onMount(() => {
        cleanupLegacyAudioKeys();
        // Quran refs (dk_words + verse_word_counts) is a 2.4 MB decoded
        // bundle used only by the Segments tab. Deferred to SegmentsTab's
        // onMount so Dashboard/Timestamps-only visitors don't pay the cost.
        const savedTab = localStorage.getItem(LS_KEYS.ACTIVE_TAB);
        const validTabs: string[] = [
            TAB_NAMES.DASHBOARD,
            TAB_NAMES.TIMESTAMPS,
            TAB_NAMES.SEGMENTS,
        ];
        if (savedTab && validTabs.includes(savedTab)) {
            setActiveTab(savedTab);
        } else {
            // First-time visitors and legacy `insp_active_tab='audio'`
            // users land on Dashboard.
            setActiveTab(TAB_NAMES.DASHBOARD);
        }
        // A shared `?segments=<slug>` link wins over the remembered tab.
        consumeSegmentsUrlParam();
        void loadCurrentUser();

        // Re-resolve identity + capabilities when the tab regains focus, so an
        // owner's permission toggle (and role changes) reflect in the UI
        // without a manual reload — the backend already enforces immediately;
        // this keeps the affordances in sync for an idle, already-loaded user.
        const onVisible = (): void => {
            if (document.visibilityState === 'visible') void loadCurrentUser();
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    });
</script>

<div class="container">
    <!-- Phones: one row; `headerFit` picks how much each part shows (data-fit). -->
    <header class:rail-aligned={activeTab === TAB_NAMES.DASHBOARD}
        class:away={headerAway} style:--header-h="{headerH}px" bind:offsetHeight={headerH}
        inert={headerAway}
        use:headerFit={{ enabled: $isPhone, key: `${shownTab}|${$localeStore}` }}>
        <ExternalLinks />
        <div class="tab-bar">
            {#each tabs as tab (tab.id)}
                <button class="tab-btn" class:active={shownTab === tab.id} data-tab={tab.id}
                    aria-label={tab.label} title={tab.label} on:click={() => pickTab(tab.id)}
                ><span class="tab-icon"><MobileIcon name={tab.icon} size={22} /></span><span class="tab-name">{tab.label}</span></button>
            {/each}
        </div>
        <div class="auth-controls">
            <span class="prefs-split">
                <LocaleSwitcher />
                <ThemeToggle />
            </span>
            <span class="prefs-combined"><HeaderPrefs /></span>
            <AuthControls />
        </div>
    </header>

    <!-- ============ Dashboard Tab ============ -->
    {#if mountedTabs.has(TAB_NAMES.DASHBOARD)}
        <div class="tab-pane" class:parked={activeTab !== TAB_NAMES.DASHBOARD}>
            <DashboardTab />
        </div>
    {/if}

    <!-- ============ Timestamps Tab ============ -->
    {#if mountedTabs.has(TAB_NAMES.TIMESTAMPS)}
        <div class="tab-pane" class:parked={activeTab !== TAB_NAMES.TIMESTAMPS}>
            <TimestampsTab />
        </div>
    {/if}

    <!-- ============ Segments Tab ============ -->
    {#if mountedTabs.has(TAB_NAMES.SEGMENTS)}
        <div class="tab-pane" class:parked={activeTab !== TAB_NAMES.SEGMENTS}>
            <SegmentsTab />
        </div>
    {/if}

    <!-- ============ Shared shell player ============
         One BottomPlayer + NowReciting for the whole app so playback,
         animation, and the waveform cursor survive Dashboard↔Timestamps
         switches (the player never unmounts). Hidden on Segments, which owns
         its own footer/transport. The Timestamps tab fills the player's
         `meta` (shuffle cycle + published-only reciter picker) and
         `center-trail` (analysis row) slots; Dashboard uses the default chip. -->
    <div class="tab-pane" class:parked={activeTab === TAB_NAMES.SEGMENTS}>
        <NowReciting />
        <BottomPlayer>
            <svelte:fragment slot="meta">
                {#if activeTab === TAB_NAMES.TIMESTAMPS}
                    <TimestampsFooterLeft />
                {:else}
                    <PlayerMetaChip
                        reciter={$playerContext.reciter}
                        delivery={$playerContext.delivery}
                        on:select={onCombinationSelect}
                    />
                {/if}
            </svelte:fragment>
            <svelte:fragment slot="loc-lead">
                {#if activeTab === TAB_NAMES.TIMESTAMPS}
                    <TimestampsFooterReport />
                {/if}
            </svelte:fragment>
            <svelte:fragment slot="center-trail">
                {#if activeTab === TAB_NAMES.TIMESTAMPS}
                    <TimestampsFooterAnalysis />
                {/if}
            </svelte:fragment>
            <svelte:fragment slot="download-lead">
                {#if activeTab === TAB_NAMES.TIMESTAMPS}
                    <TimestampsFooterOpenSegments />
                {/if}
            </svelte:fragment>
            <!-- Phone rows (BottomPlayer renders these instead of the slots above). -->
            <svelte:fragment slot="phone-identity">
                {#if activeTab === TAB_NAMES.TIMESTAMPS}
                    <TimestampsFooterLeft phone />
                {:else}
                    <PlayerMetaChip
                        reciter={$playerContext.reciter}
                        delivery={$playerContext.delivery}
                        on:select={onCombinationSelect}
                    />
                {/if}
            </svelte:fragment>
            <svelte:fragment slot="phone-more" let:download let:canDownload let:speedInMore let:speedLabel let:cycleSpeed>
                {#if activeTab === TAB_NAMES.TIMESTAMPS}
                    <TimestampsPhoneMore {download} {canDownload} {speedInMore} {speedLabel} {cycleSpeed} />
                {:else}
                    <DashboardPhoneMore {download} {canDownload} {speedInMore} {speedLabel} {cycleSpeed} />
                {/if}
            </svelte:fragment>
            <svelte:fragment slot="phone-actions">
                {#if activeTab === TAB_NAMES.TIMESTAMPS}
                    <TimestampsPhoneActions />
                {/if}
            </svelte:fragment>
        </BottomPlayer>
        <!-- Phone-only project links, pinned under the player on Dashboard. -->
        {#if activeTab === TAB_NAMES.DASHBOARD}
            <div class="shell-links"><ExternalLinks variant="strip" /></div>
        {/if}
    </div>

</div>

<!-- Single global popover surfaced by `editGate` for non-editor clicks
     on edit affordances. -->
<EditAffordancePopover />

<!-- Root-mounted sign-in modal + toast host (Phase 3). -->
<SignInModal />
<ClaimConfirmModal />
<ToastHost />

<!-- Project-overview modal — opened from the dashboard ⓘ and the segments
     guides gate; single host so it looks identical everywhere. -->
<InfoModal />

<!-- Browser-local bookmarks sidebar. -->
<BookmarksPanel />

<style>
    header {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        gap: 12px;
    }
    .tab-bar {
        display: flex;
        align-items: center;
        gap: 0;
        grid-column: 2;
        justify-self: center;
    }
    .auth-controls {
        display: flex;
        align-items: center;
        gap: 8px;
        grid-column: 3;
        justify-self: end;
    }
    /* Dashboard lays its content out as two 320px rails inset one --gutter from
       the page edge. Match that in the header (Dashboard only, since the other
       tabs are full-bleed): the project-link icons line up with the left rail's
       text column, and the auth/theme cluster with the right rail's edge. */
    header.rail-aligned :global(.link-rail) {
        /* the rail's labels (e.g. "Status") sit 16px inside the rail box and the
           icon carries 8px of inner padding, so glyph offset = gutter + 16 - 8 */
        padding-inline-start: calc(var(--gutter) + 8px);
    }
    header.rail-aligned .auth-controls {
        padding-inline-end: var(--gutter);
    }
    /* ≤ 900px: links + controls on one row, the three tabs as a full-width
       row under it (one centered row of all three no longer fits). */
    @media (max-width: 900px) {
        /* The logo column never shrinks; the controls cluster takes the rest
           and wraps (only the dev-mode role picker ever needs to). */
        header {
            grid-template-columns: auto minmax(0, 1fr);
            row-gap: var(--s-2);
        }
        header :global(.link-rail) { grid-column: 1; grid-row: 1; }
        .auth-controls {
            grid-column: 2;
            grid-row: 1;
            min-width: 0;
            flex-wrap: wrap;
            justify-content: flex-end;
            row-gap: var(--s-1);
        }
        .tab-bar {
            grid-column: 1 / -1;
            grid-row: 2;
            justify-self: stretch;
            margin-bottom: 0;
        }
        .tab-bar :global(.tab-btn) {
            flex: 1 1 0;
            min-width: 0;
        }
    }
    /* An inactive tab is parked, not display:none: content-visibility keeps its
       computed style and layout, so switching back skips restyling thousands of
       nodes. It is still unpainted, unfocusable and out of the a11y tree. */
    .tab-pane.parked { content-visibility: hidden; }
    /* Phone Segments full screen: slide up by the header's own height. */
    header {
        transition: margin-top 200ms ease, margin-bottom 200ms ease, opacity 200ms ease;
    }
    header.away {
        margin-top: calc(-1 * var(--header-h));
        margin-bottom: 0;
        opacity: 0;
    }
    @media (prefers-reduced-motion: reduce) {
        header { transition: none; }
    }
    .tab-icon,
    .prefs-combined { display: none; }
    .prefs-split { display: contents; }
    .shell-links { display: none; }
    /* Phone: the brand link icons drop out (the QUD³ mark stays) and the
       controls tighten up. The links move to a pinned strip under the
       Dashboard player; its height lifts the player stack via --shell-links-h. */
    @media (max-width: 640px) {
        :global(:root:has(.shell-links)) { --shell-links-h: 40px; }
        .shell-links {
            display: block;
            position: fixed;
            inset-inline: 0;
            bottom: 0;
            z-index: 110;
            height: var(--shell-links-h);
            background: var(--panel);
            border-top: 1px solid var(--border-quiet);
        }
        header :global(.link-rail .link:not([data-brand='qud'])) { display: none; }
        header :global(.link-rail .link[data-brand='qud']::after) { display: none; }
        header.rail-aligned :global(.link-rail) { padding-inline-start: 0; }
        /* One row: logo · tabs · controls, nothing shrinks — header-fit.ts
           measures the overflow and steps down (data-fit 0–4). */
        header {
            display: flex;
            flex-wrap: nowrap;
            align-items: center;
            gap: var(--s-1);
            /* Never widen the page: an overflowing row would make the phone
               browser zoom the whole layout out. scrollWidth still reports the
               content, so header-fit keeps measuring the real overflow. */
            overflow-x: clip;
        }
        header > :global(*) { flex: none; }
        .tab-bar {
            gap: var(--s-1);
            margin: 0;
        }
        .auth-controls {
            flex-wrap: nowrap;
            gap: var(--s-1);
            margin-inline-start: auto;
        }
        header.rail-aligned .auth-controls { padding-inline-end: 0; }
        .tab-bar .tab-btn {
            box-sizing: border-box;
            flex: none;
            height: 40px;
            min-width: 40px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            padding: 0 10px;
            font-size: var(--fs-row);
            white-space: nowrap;
            border-radius: var(--r-2);
        }
        .tab-bar .tab-btn.active {
            color: var(--accent);
            background: var(--accent-tint);
            border-color: var(--accent);
        }
        .tab-icon { display: inline-flex; }
        .tab-name { display: none; }
        /* Steps 0–1 name the active tab; the others are always icons. */
        :global(header:is([data-fit='0'], [data-fit='1'])) .tab-btn.active .tab-name { display: inline; }
        .tab-bar .tab-btn:not(.active),
        header:not(:global([data-fit='0'])):not(:global([data-fit='1'])) .tab-bar .tab-btn {
            width: 40px;
            padding: 0;
        }
        :global(header:is([data-fit='1'], [data-fit='4'])) .prefs-split { display: none; }
        :global(header:is([data-fit='1'], [data-fit='4'])) .prefs-combined { display: contents; }
        :global(header:is([data-fit='3'], [data-fit='4']) .identity .name),
        :global(header:is([data-fit='3'], [data-fit='4']) .signin-short) { display: none; }
        /* Avatar alone: a 40px square like its row-mates. */
        :global(header:is([data-fit='3'], [data-fit='4']) .identity) {
            width: 40px;
            justify-content: center;
            padding: 0;
        }
        /* Touch targets ≥ 40px (the locale switch sizes itself). */
        header :global(.link-rail .link),
        header :global(.theme-toggle) {
            min-width: 40px;
            min-height: 40px;
        }
    }
</style>
