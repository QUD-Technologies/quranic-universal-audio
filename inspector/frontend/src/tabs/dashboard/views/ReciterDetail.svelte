<script lang="ts">
    /**
     * Reciter detail modal.
     *
     * Opened from the dashboard catalog. Lists the reciter's combinations
     * in a flat table, sorted by status priority and other axes (see
     * compareDeliveries below). Selected row drives the per-combination
     * timeline pinned at the top of the modal; clicking a row updates the
     * timeline. When dashboard filters are active, matching combinations
     * are grouped above non-matching ones.
     */
    import { onDestroy, tick } from 'svelte';
    import { get } from 'svelte/store';

    import { fetchPublicReciter } from '../../../lib/api/public-reciter-detail';
    import { discardReciter, undiscardReciter } from '../../../lib/api/requests';
    import { localizeDigits } from '../../../lib/i18n/format';
    import { isRtlLocale, localeStore, tr } from '../../../lib/i18n/locale-store';
    import { vocabLabel } from '../../../lib/i18n/vocab';
    import * as m from '../../../lib/paraglide/messages';
    import Modal from '../../../lib/components/Modal.svelte';
    import MobileIcon from '../../../lib/components/mobile/MobileIcon.svelte';
    import { SIGN_IN_MESSAGES } from '../../../lib/sign-in-messages';
    import { openClaimConfirm } from '../../../lib/stores/claim-confirm-modal';
    import { currentUser, isAdmin, isOwner, isSignedIn } from '../../../lib/stores/current-user';
    import { can } from '../../../lib/stores/capabilities';
    import { playerContext } from '../../../lib/stores/player-context';
    import { isPhone } from '../../../lib/stores/viewport';
    import { openSignInModal } from '../../../lib/stores/sign-in-modal';
    import {
        type AdminDelivery,
        type AdminViewReciter,
        type PublicDelivery,
        type PublicReciter,
    } from '../../../lib/types/generated/schemas';
    import {
        bitrateLabel,
        categoryLabel,
        channelDisplay,
        countryName,
        coverageLabel,
        totalHoursLabel,
    } from '../../../lib/utils/delivery-label';
    import { compareDeliveries } from '../../../lib/utils/delivery-sort';
    import { gotoSegments } from '../../../lib/utils/goto-segments';
    import RequestForm from '../components/RequestForm.svelte';
    import CatalogEditPanel from '../components/CatalogEditPanel.svelte';
    import DeliveryCard from '../components/detail/DeliveryCard.svelte';
    import DiscardedDeliveries from '../components/detail/DiscardedDeliveries.svelte';
    import DeliveryStatusCell from './DeliveryStatusCell.svelte';
    import StateTimeline from '../components/StateTimeline.svelte';
    import { loadCatalog } from '../stores/catalog-data';
    import { closeDetail, dashboardState } from '../stores/dashboard-state';

    let reciter: (PublicReciter & Partial<AdminViewReciter>) | null = null;
    let loading = false;
    let notFound = false;
    let error: string | null = null;
    let inflight: AbortController | null = null;
    let lastFetched: string | null = null;
    let selectedSlug: string | null = null;
    let discardingSlug: string | null = null;
    let editingDelivery: AdminDelivery | null = null;
    let editingMode: 'reciter' | 'delivery' | null = null;
    /** Phone: the card whose timeline is open (`undefined` until a reciter
     *  loads, then the selected card; `null` once the user closes it). */
    let expandedSlug: string | null | undefined = undefined;
    const canCatalogEdit = can('catalog.edit');

    /** Open request form, in either user-create or admin-review mode. */
    let formState: {
        mode: 'create' | 'review';
        delivery: PublicDelivery;
    } | null = null;

    function openRequest(d: PublicDelivery): void {
        if (!isSignedIn($currentUser)) {
            openSignInModal(null, SIGN_IN_MESSAGES.request);
            return;
        }
        formState = { mode: 'create', delivery: d };
        // Load surah 1 of this combination in the bottom player so the user
        // can listen to a sample while filling out the form. Skipped for
        // by_ayah deliveries (surah-level streams aren't available — same
        // reason the row's play button hides for those). Also skipped when
        // the player already has this exact delivery loaded — don't yank
        // playback position back to 0 for the user who's already listening.
        if (reciter && d.audio_category !== 'by_ayah') {
            selectedSlug = d.slug;
            const currentSlug = $playerContext.delivery?.slug;
            if (currentSlug !== d.slug) {
                playerContext.update((s) => ({
                    ...s,
                    reciter,
                    delivery: d,
                    surahNum: 1,
                    positionMs: 0,
                    isPlaying: true,
                }));
            }
        }
    }

    function openReview(d: PublicDelivery): void {
        formState = { mode: 'review', delivery: d };
    }

    /** "Claim review" on an available-for-review row: route to the Segments
     *  tab with this reciter selected (reusing the shared deep-link), then open
     *  the claim-confirm modal. Sign-in is gated first, mirroring openRequest. */
    function claimReview(d: PublicDelivery): void {
        if (!isSignedIn($currentUser)) {
            openSignInModal(null, SIGN_IN_MESSAGES.claim);
            return;
        }
        closeDetail();
        gotoSegments(d.slug);
        openClaimConfirm(d.slug);
    }

    function closeForm(): void {
        formState = null;
    }

    async function onFormResolved(): Promise<void> {
        formState = null;
        // Refresh the modal so the row's pill (and the discarded section)
        // reflect the new state.
        if (detailId !== null) {
            lastFetched = null;
            await maybeReload(detailId);
        }
        // Also refresh the dashboard list/counts/picker behind the modal —
        // a request submit/reject/undiscard changes catalog+state, and the
        // catalog store is otherwise length-gated to its boot snapshot.
        void loadCatalog(true);
    }

    function closeCatalogEditor(): void {
        editingMode = null;
        editingDelivery = null;
    }

    async function onCatalogSaved(): Promise<void> {
        closeCatalogEditor();
        lastFetched = null;
        if (detailId !== null) await maybeReload(detailId);
        void loadCatalog(true);
    }

    function openReciterEditor(): void {
        if (!$canCatalogEdit || !reciter) return;
        editingMode = 'reciter';
        editingDelivery = null;
    }

    function openDeliveryEditor(d: PublicDelivery | AdminDelivery, ev?: Event): void {
        ev?.stopPropagation();
        if (!$canCatalogEdit) return;
        editingMode = 'delivery';
        editingDelivery = d as AdminDelivery;
    }

    async function onUndiscard(d: AdminDelivery): Promise<void> {
        if (d.cleanup_status === 'pending' || d.cleanup_status === 'failed') {
            return;
        }
        const reason = window.prompt(
            m.dashboard_detail_undiscard_prompt(),
            '',
        );
        if (reason === null) return;
        const trimmed = reason.trim();
        if (trimmed.length < 10) {
            window.alert(m.dashboard_detail_reason_too_short());
            return;
        }
        try {
            await undiscardReciter(d.slug, trimmed);
            await onFormResolved();
        } catch (e) {
            window.alert(m.dashboard_detail_undiscard_failed({ message: (e as Error).message }));
        }
    }

    async function onDiscard(d: PublicDelivery): Promise<void> {
        if (discardingSlug !== null) return;
        if (!window.confirm(m.dashboard_detail_discard_confirm())) return;
        const reason = window.prompt(m.dashboard_detail_discard_prompt(), '');
        if (reason === null) return;
        const trimmed = reason.trim();
        if (trimmed.length < 10) {
            window.alert(m.dashboard_detail_reason_too_short());
            return;
        }
        discardingSlug = d.slug;
        try {
            await discardReciter(d.slug, trimmed);
            await onFormResolved();
        } catch (e) {
            window.alert(m.dashboard_detail_discard_failed({ message: (e as Error).message }));
            lastFetched = null;
            if (detailId !== null) await maybeReload(detailId);
        } finally {
            discardingSlug = null;
        }
    }

    $: detailView = $dashboardState.view.kind === 'detail' ? $dashboardState.view : null;
    $: detailId = detailView?.reciterId ?? null;
    $: void maybeReload(detailId);

    async function maybeReload(id: string | null): Promise<void> {
        if (id === null) {
            reciter = null;
            lastFetched = null;
            selectedSlug = null;
            return;
        }
        if (id === lastFetched) return;
        lastFetched = id;
        inflight?.abort();
        inflight = new AbortController();
        loading = true;
        notFound = false;
        error = null;
        reciter = null;
        selectedSlug = null;
        expandedSlug = undefined;
        try {
            const result = await fetchPublicReciter(id, inflight.signal);
            if (result === null) notFound = true;
            else {
                reciter = result;
                // Pre-select the slug requested by the caller (e.g. from the
                // bottom player's state pill), if it exists on this reciter.
                const req = detailView?.initialSlug;
                if (req) {
                    const match = result.deliveries.find((d) => d.slug === req);
                    if (match) {
                        selectedSlug = req;
                        // Auto-open the RequestForm when the caller asked to
                        // land directly on the request modal (submit-recitation
                        // wizard → existing-combo path).
                        if (detailView?.openRequest) openRequest(match);
                        if (get(isPhone)) void revealCard(req);
                    }
                }
            }
        } catch (e) {
            if ((e as Error).name === 'AbortError') return;
            error = (e as Error).message ?? m.dashboard_detail_load_error_fallback();
        } finally {
            loading = false;
        }
    }

    onDestroy(() => inflight?.abort());

    /** Phone deep link (player state pill, submit wizard): scroll its card into view. */
    async function revealCard(slug: string): Promise<void> {
        await tick();
        document.querySelector(`[data-delivery-slug="${CSS.escape(slug)}"]`)?.scrollIntoView({ block: 'start' });
    }

    $: if (expandedSlug === undefined && selectedSlug) expandedSlug = selectedSlug;

    function toggleCard(d: PublicDelivery): void {
        selectedSlug = d.slug;
        expandedSlug = expandedSlug === d.slug ? null : d.slug;
    }

    function playCard(d: PublicDelivery): void {
        if (!reciter) return;
        selectedSlug = d.slug;
        playerContext.update((s) => ({
            ...s,
            reciter,
            delivery: d,
            surahNum: s.surahNum ?? 1,
            positionMs: 0,
            isPlaying: true,
        }));
    }

    interface ColSpec {
        key: 'riwayah' | 'style' | 'context' | 'year' | 'category' | 'coverage' | 'channel' | 'bitrate' | 'hours';
        label: () => string;
        present: (_d: PublicDelivery) => boolean;
        value: (_d: PublicDelivery) => string;
    }

    const ALL_COLS: ColSpec[] = [
        { key: 'riwayah', label: m.dashboard_detail_col_riwayah, present: (d) => !!d.riwayah, value: (d) => vocabLabel('riwayah', d.riwayah) },
        { key: 'style',   label: m.dashboard_detail_col_style,   present: (d) => !!d.style,   value: (d) => vocabLabel('style', d.style) },
        { key: 'context', label: m.dashboard_detail_col_context, present: (d) => !!d.recording_context, value: (d) => vocabLabel('context', d.recording_context) },
        { key: 'year',    label: m.dashboard_detail_col_year,    present: (d) => d.recording_year != null, value: (d) => (d.recording_year != null ? localizeDigits(d.recording_year) : '') },
        { key: 'category', label: m.dashboard_detail_col_category, present: (d) => !!d.audio_category, value: (d) => categoryLabel(d) },
        { key: 'coverage', label: m.dashboard_detail_col_coverage, present: (d) => d.chapter_count > 0, value: (d) => coverageLabel(d) },
        { key: 'channel', label: m.dashboard_detail_col_channel, present: (d) => !!d.channel, value: (d) => channelDisplay(d) },
        { key: 'bitrate', label: m.dashboard_detail_col_bitrate, present: (d) => d.bitrate_kbps_nominal != null || !!d.bitrate_mode, value: (d) => bitrateLabel(d) },
        { key: 'hours',   label: m.dashboard_detail_col_hours, present: (d) => d.total_duration_sec != null, value: (d) => totalHoursLabel(d) },
    ];

    $: visibleCols = reciter
        ? ALL_COLS.filter((c) => reciter!.deliveries.some(c.present))
        : [];

    // ---- filter-match partition (ignore status axis) ----
    const AXIS_TAGS: Record<string, (_d: PublicDelivery) => string[]> = {
        riwayah: (d) => [d.riwayah],
        style: (d) => [d.style],
        coverage: (d) => [d.coverage_kind],
        recording_context: (d) => (d.recording_context ? [d.recording_context] : []),
        channel: (d) => [d.channel],
    };

    function matchesActiveFilters(
        d: PublicDelivery,
        filters: Record<string, Set<string>>,
    ): boolean {
        for (const [axisKey, tags] of Object.entries(filters)) {
            if (axisKey === 'status') continue;
            if (!tags || tags.size === 0) continue;
            const tagsOf = AXIS_TAGS[axisKey];
            if (!tagsOf) continue;
            const dTags = tagsOf(d);
            if (!dTags.some((t) => tags.has(t))) return false;
        }
        return true;
    }

    $: sortedDeliveries = reciter
        ? [...reciter.deliveries].sort(compareDeliveries)
        : [];

    $: hasFacetFilters = (() => {
        for (const [k, set] of Object.entries($dashboardState.activeFilters)) {
            if (k === 'status') continue;
            if (set && set.size > 0) return true;
        }
        return false;
    })();

    $: partition = (() => {
        if (!hasFacetFilters) {
            return { matching: sortedDeliveries, other: [] as PublicDelivery[] };
        }
        const matching: PublicDelivery[] = [];
        const other: PublicDelivery[] = [];
        for (const d of sortedDeliveries) {
            if (matchesActiveFilters(d, $dashboardState.activeFilters)) matching.push(d);
            else other.push(d);
        }
        return { matching, other };
    })();

    // Default selection: first row of the matching group (or first row overall).
    $: defaultSlug = partition.matching[0]?.slug ?? partition.other[0]?.slug ?? null;
    $: if (defaultSlug && (selectedSlug === null || !sortedDeliveries.some((d) => d.slug === selectedSlug))) {
        selectedSlug = defaultSlug;
    }

    $: selectedDelivery = sortedDeliveries.find((d) => d.slug === selectedSlug) ?? null;

    function playDelivery(d: PublicDelivery, ev: Event): void {
        ev.stopPropagation();
        if (!reciter) return;
        selectedSlug = d.slug;
        playerContext.update((s) => ({
            ...s,
            reciter,
            delivery: d,
            surahNum: s.surahNum ?? 1,
            positionMs: 0,
            isPlaying: true,
        }));
    }

    function selectRow(d: PublicDelivery): void {
        selectedSlug = d.slug;
    }

    $: open = detailId !== null;

    // Locale-reactive chrome strings (legacy Svelte-4 `$:` idiom).
    $: lang = $localeStore;
    // Phone page title: the name in the reader's script first (Arabic name in
    // an RTL locale when there is one), the other under it.
    $: arFirst = isRtlLocale(lang) && !!reciter?.name_ar;
    $: phTitle = (arFirst ? reciter?.name_ar : reciter?.name) ?? '';
    $: phOtherName = arFirst ? reciter?.name ?? '' : reciter?.name_ar ?? '';
    $: loadingLabel = tr(lang, m.common_state_loading());
    $: regionAriaLabel = tr(lang, m.dashboard_detail_region_aria_label());
    $: notFoundLabel = tr(lang, m.dashboard_detail_not_found());
    $: retryLabel = tr(lang, m.common_action_retry());
    $: noCombinationsLabel = tr(lang, m.dashboard_detail_no_combinations());
    $: playColAriaLabel = tr(lang, m.dashboard_detail_col_play_aria_label());
    $: stateColLabel = tr(lang, m.dashboard_detail_col_state());
    $: groupMatchingLabel = tr(lang, m.dashboard_detail_group_matching());
    $: groupOtherLabel = tr(lang, m.dashboard_detail_group_other());
    $: playCombinationAriaLabel = tr(lang, m.dashboard_detail_play_combination_aria_label());
    $: openSourceTitle = tr(lang, m.dashboard_detail_open_source_title());
    $: requestButtonLabel = tr(lang, m.dashboard_detail_request_button());
    $: reviewRequestTitle = tr(lang, m.dashboard_detail_review_request_title());
    $: claimReviewTitle = tr(lang, m.dashboard_detail_claim_review_title());
    $: claimReviewButtonLabel = tr(lang, m.dashboard_detail_claim_review_button());
    $: discardedAriaLabel = tr(lang, m.dashboard_detail_discarded_aria_label());
    $: discardedHeadingLabel = tr(lang, m.dashboard_detail_discarded_heading());
    $: discardedNoteVisibility = tr(lang, m.dashboard_detail_discarded_note_visibility());
    $: discardedNoteOwner = tr(lang, m.dashboard_detail_discarded_note_owner());
    $: undiscardButtonLabel = tr(lang, m.dashboard_detail_undiscard_button());
    $: discardButtonLabel = tr(lang, m.dashboard_detail_discard_button());
    $: discardTitle = tr(lang, m.dashboard_detail_discard_title());
    $: cleanupPendingLabel = tr(lang, m.dashboard_detail_cleanup_pending());
    $: cleanupFailedLabel = tr(lang, m.dashboard_detail_cleanup_failed());
    $: retryDiscardLabel = tr(lang, m.dashboard_detail_retry_discard());
</script>

{#if $isPhone}
<Modal {open} backOnPhone title={phTitle || loadingLabel} on:close={closeDetail}>
    <div slot="header" class="ph-head">
        <h2 class="ph-title" class:ar={arFirst}>{phTitle}</h2>
        {#if reciter && $canCatalogEdit}
            <button type="button" class="ph-edit" aria-label={m.dashboard_catalog_edit_reciter()} title={m.dashboard_catalog_edit_reciter()} on:click={openReciterEditor}>
                <MobileIcon name="edit" size={20} />
            </button>
        {/if}
    </div>
    <div class="detail phone" role="region" aria-label={regionAriaLabel}>
        {#if loading}
            <div class="state">{loadingLabel}</div>
        {:else if notFound}
            <div class="state"><p>{notFoundLabel}</p></div>
        {:else if error}
            <div class="state error">
                <p>{error}</p>
                <button class="link" on:click={() => { lastFetched = null; void maybeReload(detailId); }}>{retryLabel}</button>
            </div>
        {:else if reciter}
            {#if phOtherName || reciter.country}
                <div class="ph-sub">
                    {#if phOtherName}<span class="ph-other" class:ar={!arFirst}>{phOtherName}</span>{/if}
                    {#if reciter.country}<span class="ph-country">{countryName(reciter.country, lang)}</span>{/if}
                </div>
            {/if}

            {#if editingMode && $canCatalogEdit}
                <CatalogEditPanel
                    mode={editingMode}
                    reciter={reciter as AdminViewReciter}
                    delivery={editingDelivery}
                    onSaved={onCatalogSaved}
                    onClose={closeCatalogEditor}
                />
            {/if}

            {#if reciter.deliveries.length === 0}
                <div class="state">{noCombinationsLabel}</div>
            {:else}
                {#each hasFacetFilters && partition.matching.length > 0
                    ? [{ key: 'matching', label: groupMatchingLabel, rows: partition.matching, dim: false }, { key: 'other', label: groupOtherLabel, rows: partition.other, dim: true }]
                    : [{ key: 'all', label: '', rows: sortedDeliveries, dim: false }] as group (group.key)}
                    {#if group.rows.length > 0}
                        {#if group.label}
                            <h3 class="ph-group">{group.label}<span class="group-count">{tr(lang, localizeDigits(group.rows.length))}</span></h3>
                        {/if}
                        {#each group.rows as d (d.slug)}
                            <div data-delivery-slug={d.slug}>
                                <DeliveryCard
                                    delivery={d}
                                    expanded={expandedSlug === d.slug}
                                    dim={group.dim}
                                    isAdmin={$isAdmin}
                                    isOwner={$isOwner}
                                    canEdit={$canCatalogEdit}
                                    busy={discardingSlug === d.slug}
                                    onToggle={() => toggleCard(d)}
                                    onPlay={() => playCard(d)}
                                    onRequest={() => openRequest(d)}
                                    onReview={() => openReview(d)}
                                    onClaimReview={() => claimReview(d)}
                                    onDiscard={() => onDiscard(d)}
                                    onEdit={() => openDeliveryEditor(d)}
                                />
                            </div>
                        {/each}
                    {/if}
                {/each}
            {/if}

            {#if $isAdmin && reciter.discarded_deliveries && reciter.discarded_deliveries.length > 0}
                <DiscardedDeliveries
                    deliveries={reciter.discarded_deliveries}
                    isOwner={$isOwner}
                    canEdit={$canCatalogEdit}
                    busySlug={discardingSlug}
                    onEdit={(d) => openDeliveryEditor(d)}
                    onDiscard={onDiscard}
                    onUndiscard={onUndiscard}
                />
            {/if}
        {/if}
    </div>
</Modal>
{:else}
<Modal {open} title={null} on:close={closeDetail}>
    <div class="detail" role="region" aria-label={regionAriaLabel}>
        {#if loading}
            <div class="state">{loadingLabel}</div>
        {:else if notFound}
            <div class="state">
                <p>{notFoundLabel}</p>
            </div>
        {:else if error}
            <div class="state error">
                <p>{error}</p>
                <button class="link" on:click={() => { lastFetched = null; void maybeReload(detailId); }}>{retryLabel}</button>
            </div>
        {:else if reciter}
            <header class="head">
                <div class="names">
                    <h2 class="name-en">{reciter.name}</h2>
                    {#if reciter.name_ar}
                        <span class="name-ar" dir="rtl">{reciter.name_ar}</span>
                    {/if}
                </div>
                {#if reciter.country}
                    <div class="country">{countryName(reciter.country, lang)}</div>
                {/if}
                {#if $canCatalogEdit}
                    <button type="button" class="edit-button" title={m.dashboard_catalog_edit_reciter()} on:click={openReciterEditor}>{m.dashboard_catalog_edit_reciter()}</button>
                {/if}
            </header>

            <div class="timeline-pin">
                <StateTimeline delivery={selectedDelivery} />
            </div>

            {#if editingMode && $canCatalogEdit}
                <CatalogEditPanel
                    mode={editingMode}
                    reciter={reciter as AdminViewReciter}
                    delivery={editingDelivery}
                    onSaved={onCatalogSaved}
                    onClose={closeCatalogEditor}
                />
            {/if}

            {#if reciter.deliveries.length === 0}
                <div class="state">{noCombinationsLabel}</div>
            {:else}
                <div class="table-wrap">
                    <table class="combinations">
                        <thead>
                            <tr>
                                <th class="col-play" aria-label={playColAriaLabel}></th>
                                {#each visibleCols as col (col.key)}
                                    <th>{tr(lang, col.label())}</th>
                                {/each}
                                <th class="col-state">{stateColLabel}</th>
                                {#if $canCatalogEdit}<th class="col-edit">{m.dashboard_catalog_edit_delivery()}</th>{/if}
                            </tr>
                        </thead>
                        {#if hasFacetFilters && partition.matching.length > 0}
                            <tbody>
                                <tr class="group-head">
                                    <td colspan={visibleCols.length + 2 + ($canCatalogEdit ? 1 : 0)}>
                                        {groupMatchingLabel}
                                        <span class="group-count">{tr(lang, localizeDigits(partition.matching.length))}</span>
                                    </td>
                                </tr>
                                {#each partition.matching as d (d.slug)}
                                    <tr
                                        class="row"
                                        class:selected={d.slug === selectedSlug}
                                        on:click={() => selectRow(d)}
                                    >
                                        <td class="col-play">
                                            {#if d.audio_category !== 'by_ayah'}
                                                <button
                                                    type="button"
                                                    class="play"
                                                    aria-label={playCombinationAriaLabel}
                                                    on:click={(e) => playDelivery(d, e)}
                                                >▶</button>
                                            {/if}
                                        </td>
                                        {#each visibleCols as col (col.key)}
                                            <td class={`cell cell-${col.key}`}>{#if col.key === 'channel' && d.source_url}<a class="source-link" href={d.source_url} target="_blank" rel="noopener noreferrer" title={openSourceTitle} on:click|stopPropagation>{col.value(d)}</a>{:else}{col.value(d)}{/if}</td>
                                        {/each}
                                        <td class="col-state"><DeliveryStatusCell delivery={d} isAdmin={$isAdmin} isOwner={$isOwner} busy={discardingSlug === d.slug} requestLabel={requestButtonLabel} reviewRequestTitle={reviewRequestTitle} claimReviewTitle={claimReviewTitle} claimReviewButtonLabel={claimReviewButtonLabel} discardLabel={discardButtonLabel} discardTitle={discardTitle} onRequest={openRequest} onReview={openReview} onClaimReview={claimReview} onDiscard={onDiscard} /></td>
                                        {#if $canCatalogEdit}<td class="col-edit"><button type="button" class="edit-icon" title={m.dashboard_catalog_edit_delivery()} on:click={(e) => openDeliveryEditor(d, e)}>✎</button></td>{/if}
                                    </tr>
                                {/each}
                            </tbody>
                            {#if partition.other.length > 0}
                                <tbody>
                                    <tr class="group-head other">
                                        <td colspan={visibleCols.length + 2}>
                                            {groupOtherLabel}
                                            <span class="group-count">{tr(lang, localizeDigits(partition.other.length))}</span>
                                        </td>
                                    </tr>
                                    {#each partition.other as d (d.slug)}
                                        <tr
                                            class="row dim"
                                            class:selected={d.slug === selectedSlug}
                                            on:click={() => selectRow(d)}
                                        >
                                            <td class="col-play">
                                                {#if d.audio_category !== 'by_ayah'}
                                                    <button
                                                        type="button"
                                                        class="play"
                                                        aria-label={playCombinationAriaLabel}
                                                        on:click={(e) => playDelivery(d, e)}
                                                    >▶</button>
                                                {/if}
                                            </td>
                                            {#each visibleCols as col (col.key)}
                                                <td class={`cell cell-${col.key}`}>{#if col.key === 'channel' && d.source_url}<a class="source-link" href={d.source_url} target="_blank" rel="noopener noreferrer" title={openSourceTitle} on:click|stopPropagation>{col.value(d)}</a>{:else}{col.value(d)}{/if}</td>
                                            {/each}
                                            <td class="col-state"><DeliveryStatusCell delivery={d} isAdmin={$isAdmin} isOwner={$isOwner} busy={discardingSlug === d.slug} requestLabel={requestButtonLabel} reviewRequestTitle={reviewRequestTitle} claimReviewTitle={claimReviewTitle} claimReviewButtonLabel={claimReviewButtonLabel} discardLabel={discardButtonLabel} discardTitle={discardTitle} onRequest={openRequest} onReview={openReview} onClaimReview={claimReview} onDiscard={onDiscard} /></td>
                                            {#if $canCatalogEdit}<td class="col-edit"><button type="button" class="edit-icon" title={m.dashboard_catalog_edit_delivery()} on:click={(e) => openDeliveryEditor(d, e)}>✎</button></td>{/if}
                                        </tr>
                                    {/each}
                                </tbody>
                            {/if}
                        {:else}
                            <tbody>
                                {#each sortedDeliveries as d (d.slug)}
                                    <tr
                                        class="row"
                                        class:selected={d.slug === selectedSlug}
                                        on:click={() => selectRow(d)}
                                    >
                                        <td class="col-play">
                                            {#if d.audio_category !== 'by_ayah'}
                                                <button
                                                    type="button"
                                                    class="play"
                                                    aria-label={playCombinationAriaLabel}
                                                    on:click={(e) => playDelivery(d, e)}
                                                >▶</button>
                                            {/if}
                                        </td>
                                        {#each visibleCols as col (col.key)}
                                            <td class={`cell cell-${col.key}`}>{#if col.key === 'channel' && d.source_url}<a class="source-link" href={d.source_url} target="_blank" rel="noopener noreferrer" title={openSourceTitle} on:click|stopPropagation>{col.value(d)}</a>{:else}{col.value(d)}{/if}</td>
                                        {/each}
                                        <td class="col-state"><DeliveryStatusCell delivery={d} isAdmin={$isAdmin} isOwner={$isOwner} busy={discardingSlug === d.slug} requestLabel={requestButtonLabel} reviewRequestTitle={reviewRequestTitle} claimReviewTitle={claimReviewTitle} claimReviewButtonLabel={claimReviewButtonLabel} discardLabel={discardButtonLabel} discardTitle={discardTitle} onRequest={openRequest} onReview={openReview} onClaimReview={claimReview} onDiscard={onDiscard} /></td>
                                        {#if $canCatalogEdit}<td class="col-edit"><button type="button" class="edit-icon" title={m.dashboard_catalog_edit_delivery()} on:click={(e) => openDeliveryEditor(d, e)}>✎</button></td>{/if}
                                    </tr>
                                {/each}
                            </tbody>
                        {/if}
                    </table>
                </div>
            {/if}

            {#if $isAdmin && reciter.discarded_deliveries && reciter.discarded_deliveries.length > 0}
                <DiscardedDeliveries
                    deliveries={reciter.discarded_deliveries}
                    isOwner={$isOwner}
                    canEdit={$canCatalogEdit}
                    busySlug={discardingSlug}
                    onEdit={(d) => openDeliveryEditor(d)}
                    onDiscard={onDiscard}
                    onUndiscard={onUndiscard}
                />
            {/if}
        {/if}
    </div>
</Modal>
{/if}

{#if formState && reciter}
    <div
        class="form-backdrop"
        role="presentation"
        on:click={(e) => { if (e.target === e.currentTarget) closeForm(); }}
    >
        <RequestForm
            mode={formState.mode}
            {reciter}
            delivery={formState.delivery}
            on:submitted={onFormResolved}
            on:rejected={onFormResolved}
            on:close={closeForm}
        />
    </div>
{/if}

<style>
    .detail {
        padding: var(--s-4) var(--s-6) var(--s-6);
        /* Fill the modal shell rather than force a fixed width — the Modal card
           caps at 1080px, so a wider detail overflowed and scrolled the body
           horizontally. Filling also keeps the timeline-pin's negative-margin
           bleed aligned to the body edges. */
        width: 100%;
        min-height: 240px;
    }
    .state {
        padding: var(--s-12) 0;
        text-align: center;
        color: var(--text-muted);
        font-size: var(--fs-meta);
    }
    .state.error { color: var(--state-error-fg); }
    .link {
        background: transparent;
        border: 0;
        color: var(--accent);
        cursor: pointer;
        font-size: var(--fs-meta);
        text-decoration: underline;
        text-underline-offset: 3px;
        margin-top: var(--s-2);
    }

    .head {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--s-1);
        padding-bottom: var(--s-3);
        border-bottom: 1px solid var(--border-quiet);
        margin-bottom: var(--s-2);
    }
    .names {
        display: flex;
        align-items: baseline;
        gap: var(--s-3);
        flex-wrap: wrap;
    }
    .name-en {
        font-size: var(--fs-h3);
        font-weight: 500;
        color: var(--text-primary);
        margin: 0;
    }
    .name-ar {
        font-size: var(--fs-body);
        color: var(--text-secondary);
        font-family: var(--font-arabic, inherit);
    }
    .country {
        font-size: var(--fs-meta);
        color: var(--text-muted);
    }
    .edit-button {
        align-self: flex-start;
        border: 1px solid var(--border-default);
        border-radius: var(--r-1);
        padding: var(--s-2) var(--s-3);
        background: transparent;
        color: var(--text-secondary);
        cursor: pointer;
        font: inherit;
        font-size: var(--fs-meta);
    }
    .edit-button:hover, .edit-icon:hover {
        color: var(--accent);
        border-color: var(--accent);
    }

    /* Pin the timeline to the modal scroll container so the table can
       scroll under it. The closest scrolling ancestor is `.modal-body`. */
    .timeline-pin {
        position: sticky;
        top: 0;
        z-index: 2;
        background: var(--canvas);
        padding-bottom: var(--s-2);
        margin: 0 calc(var(--s-6) * -1) var(--s-3);
        padding-inline-start: var(--s-6);
        padding-inline-end: var(--s-6);
        border-bottom: 1px solid var(--border-quiet);
    }

    .table-wrap { overflow-x: auto; }
    .combinations {
        width: 100%;
        border-collapse: collapse;
        font-size: var(--fs-meta);
    }
    .combinations thead th {
        text-align: start;
        font-weight: 500;
        color: var(--text-muted);
        text-transform: uppercase;
        letter-spacing: 0.08em;
        font-size: 10.5px;
        padding: var(--s-2) var(--s-3);
        border-bottom: 1px solid var(--border-quiet);
        white-space: nowrap;
        position: sticky;
        top: 0;
        background: var(--canvas);
    }
    .combinations tbody td {
        padding: var(--s-3);
        color: var(--text-secondary);
        border-bottom: 1px solid var(--border-quiet);
        vertical-align: middle;
        white-space: nowrap;
    }
    .row { cursor: pointer; }
    .row:hover td { background: var(--panel); }
    .row.selected td {
        background: var(--accent-tint-soft);
    }
    .row.dim td { color: var(--text-muted); }
    .group-head td {
        padding: var(--s-3) var(--s-3) var(--s-2);
        color: var(--text-muted);
        font-size: 10.5px;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        background: var(--panel);
        border-bottom: 1px solid var(--border-quiet);
    }
    .group-count {
        margin-inline-start: var(--s-2);
        color: var(--text-faint);
        font-variant-numeric: tabular-nums;
        font-family: var(--font-mono);
        text-transform: none;
    }
    .col-play { width: 36px; }
    .col-state { text-align: start; }
    .col-edit { width: 30px; text-align: center; }
    .edit-icon {
        width: 26px;
        height: 26px;
        border: 1px solid var(--border-default);
        border-radius: 50%;
        background: transparent;
        color: var(--text-muted);
        cursor: pointer;
        line-height: 1;
    }
    .cell-coverage,
    .cell-bitrate,
    .cell-hours,
    .cell-year { font-family: var(--font-mono); font-variant-numeric: tabular-nums; color: var(--text-primary); }
    /* Channel cell hyperlinks to the originating source (e.g. a YouTube playlist)
       when the delivery carries a source_url. */
    .source-link {
        color: inherit;
        text-decoration: underline;
        text-underline-offset: 2px;
        text-decoration-thickness: 1px;
        text-decoration-color: color-mix(in srgb, currentColor 40%, transparent);
    }
    .source-link:hover { text-decoration-color: currentColor; }

    .play {
        width: 26px; height: 26px;
        border-radius: 50%;
        border: 1px solid var(--border-default);
        background: transparent;
        color: var(--text-muted);
        display: inline-flex; align-items: center; justify-content: center;
        cursor: pointer;
        transition: color var(--t-fast), border-color var(--t-fast), background var(--t-fast);
    }
    .play:hover {
        color: var(--accent);
        border-color: var(--accent);
        background: var(--accent-tint-soft);
    }

    /* Request button — replaces the "Available for request" pill for
       signed-in non-admin viewers. Compact so it doesn't reflow the row. */
    .request-btn {
        background: var(--state-available-request-bg);
        color: var(--state-available-request-fg);
        border: 1px solid var(--state-available-request-fg);
        border-radius: 999px;
        padding: 2px 10px;
        font-size: 11px;
        cursor: pointer;
        transition: background var(--t-fast), color var(--t-fast);
    }
    .request-btn:hover {
        background: var(--state-available-request-fg);
        color: var(--canvas);
    }
    /* Pill-as-button: admin click target on the "Requested" pill that opens
       the review form. Strips the default button chrome so the pill renders
       identically to the non-interactive variant. */
    .pill-as-btn {
        background: transparent;
        border: 0;
        padding: 0;
        cursor: pointer;
    }

    /* Inner sub-modal hosting the RequestForm. Must sit above the reciter
       Modal's backdrop (z 120) without nesting Modal (which would compete on
       focus trap + scroll lock), and above the bottom player (z 110). */
    .form-backdrop {
        position: fixed;
        inset: 0;
        background: oklch(0.06 0.005 268 / 0.65);
        z-index: 130;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: var(--s-6);
        /* Reserve the bottom player's height so the centered modal — and its
           footer — stay clear of where the player sits. */
        padding-bottom: calc(var(--s-6) + var(--player-h, 72px));
    }
    /* Phone: the request form is a full-screen page above the reciter page. */
    @media (max-width: 640px) {
        .form-backdrop {
            padding: 0;
            align-items: stretch;
            background: var(--canvas);
        }
    }

    /* ---------- Phone: full-screen page, combination cards ---------- */
    .ph-head {
        display: flex;
        flex: 1;
        align-items: center;
        gap: var(--s-2);
        min-width: 0;
    }
    .ph-title {
        flex: 1;
        min-width: 0;
        margin: 0;
        font-size: var(--fs-h3);
        font-weight: 500;
        line-height: 1.25;
        color: var(--text-primary);
        overflow-wrap: anywhere;
    }
    .ph-edit {
        display: grid;
        place-items: center;
        flex: none;
        width: 44px;
        height: 44px;
        padding: 0;
        color: var(--text-secondary);
        background: transparent;
        border: none;
        border-radius: var(--r-2);
        cursor: pointer;
    }
    .detail.phone {
        padding: 0 var(--s-4) var(--s-6);
        min-height: 0;
    }
    .ph-sub {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: var(--s-1) var(--s-3);
        padding: var(--s-2) 0 var(--s-3);
        border-bottom: 1px solid var(--border-quiet);
    }
    .ph-other {
        font-size: var(--fs-body);
        color: var(--text-secondary);
    }
    .ph-other.ar,
    .ph-title.ar {
        font-family: var(--font-arabic, inherit);
    }
    .ph-other.ar {
        font-size: 1.15rem;
    }
    .ph-country {
        font-size: var(--fs-meta);
        color: var(--text-muted);
    }
    .ph-group {
        margin: var(--s-4) 0 0;
        padding-bottom: var(--s-2);
        font-size: var(--fs-meta);
        font-weight: 500;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--text-muted);
        border-bottom: 1px solid var(--border-quiet);
    }
</style>
