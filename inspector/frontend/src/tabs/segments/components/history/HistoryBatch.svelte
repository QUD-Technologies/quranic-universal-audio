<script lang="ts">
    /**
     * HistoryBatch — one card for a single OpFlatItem in the history list.
     *
     * Dispatches across four item shapes:
     *   1. `strip-specials-card`  → "Deletion ×N" card with a single before
     *      snapshot + `(×N deleted)` placeholder.
     *   2. `multi-chapter-card`   → summary card listing touched chapters
     *      (no diff view).
     *   3. `revert-card`          → header-only badge marking the batch
     *      as Reverted.
     *   4. `op-card` (default)    → delegates to <HistoryOp> (handles both
     *      single and grouped ops).
     *
     * Header: op-type badge + follow-up badges, fix-kind chips, issue-delta
     * badges, "Reverted" badge, chapter name, formatted date, Undo/Discard.
     */

    import { editGate } from '../../../../lib/actions/editGate';
    import { localeStore, tr } from '../../../../lib/i18n/locale-store';
    import * as m from '../../../../lib/paraglide/messages';
    import { editingMode } from '../../../../lib/stores/editing-mode';
    import type { EditOp } from '../../../../lib/types/view-models';
    import { surahOptionText } from '../../../../lib/utils/surah-info';
    import {
        formatHistDate,
        type HistorySnapshot,
        type OpFlatItem,
        SHORT_LABELS,
        snapToSeg,
    } from '../../stores/history';
    import { undoPending } from '../../stores/undo-pending';
    import type { PreviewPlaybackContext } from '../../utils/playback/preview';
    import { editOpLabel } from '../../i18n/history-labels';
    import {
        onOpUndoClick,
        onPendingOpsDiscard,
    } from '../../utils/save/undo';
    import { deriveOpIssueDelta } from '../../utils/validation/classified-issues';
    import SegmentRow from '../list/SegmentRow.svelte';
    import GuideFlagButton from './GuideFlagButton.svelte';
    import { isPhone } from '../../../../lib/stores/viewport';
    import HistoryOp from './HistoryOp.svelte';
    import HistorySeparator from './HistorySeparator.svelte';

    // Props ------------------------------------------------------------------

    export let item: OpFlatItem;
    export let previewCtx: PreviewPlaybackContext | undefined = undefined;
    /** `'history'` (default) renders Undo on saved batches; `'preview'` (set
     *  by SavePreview) suppresses Undo so the save-preview surface only ever
     *  exposes Discard for pending ops. */
    export let mode: 'preview' | 'history' = 'history';

    // Derived header bits ----------------------------------------------------

    $: group = item.group;
    $: primary = group[0];
    $: followUp = (() => {
        const m: Record<string, number> = {};
        for (let i = 1; i < group.length; i++) {
            const t = group[i]!.op_type;
            m[t] = (m[t] || 0) + 1;
        }
        return m;
    })();
    $: fixKinds = (() => {
        const set = new Set<string>();
        for (const op of group) {
            if (op.fix_kind && op.fix_kind !== 'manual') set.add(op.fix_kind);
        }
        if (item.type === 'strip-specials-card' || item.type === 'multi-chapter-card') {
            set.add('auto_fix');
        }
        return [...set];
    })();
    $: issueDelta = group.length > 0 ? deriveOpIssueDelta(group) : { resolved: [], introduced: [] };

    // Strip-specials single-snapshot diff (shared "before" card + empty-after).
    $: stripSnap = item.type === 'strip-specials-card'
        ? ((group[0]?.targets_before?.[0]) as HistorySnapshot | undefined) ?? null
        : null;

    // Per-card expand/collapse for strip-specials cards. When expanded, each
    // deletion op renders as its own indented SegmentRow so a maintainer can
    // listen through every entry rather than just the representative one.
    let stripExpanded = false;
    $: canExpandStrip = item.type === 'strip-specials-card' && group.length > 1;
    function toggleStripExpanded(): void {
        if (canExpandStrip) stripExpanded = !stripExpanded;
    }

    // Undo / discard handlers ------------------------------------------------
    function handleDiscardClick(e: MouseEvent): void {
        if (item.chapter == null) return;
        const btn = e.currentTarget as HTMLButtonElement;
        const opIds = (group as EditOp[]).map((op) => op.op_id);
        onPendingOpsDiscard(item.chapter, opIds, btn);
    }
    function handleUndoClick(): void {
        const bid = item.batchId;
        if (!bid) return;
        const opIds = (group as EditOp[]).map((op) => op.op_id);
        void onOpUndoClick(bid, opIds);
    }
    $: undoKey = item.batchId
        ? `${item.batchId}:${(group as EditOp[]).map((op) => op.op_id).join(',')}`
        : '';
    $: isUndoing = undoKey ? $undoPending.has(undoKey) : false;

    // Dev-only guide flagging — typed view of the op group for GuideFlagButton.
    $: flagGroup = group as EditOp[];

    $: revertedBadge = tr($localeStore, m.segments_history_reverted_badge());
    $: discardButtonLabel = tr($localeStore, m.segments_history_discard_button());
    $: undoButtonLabel = tr($localeStore, isUndoing ? m.segments_history_op_undoing_button() : m.segments_history_op_undo_button());
    $: deletedPlaceholder = tr($localeStore, m.segments_history_deleted_placeholder());
    $: batchDateLabel = tr($localeStore, formatHistDate(item.date || null));
</script>

<div class="seg-history-batch" class:is-revert={item.isRevert}>
    <div class="seg-history-batch-header">
        {#if item.type === 'strip-specials-card'}
            <span class="seg-history-op-type-badge">{m.segments_history_deletion_badge({ n: group.length })}</span>
        {:else if item.type === 'multi-chapter-card'}
            <span class="seg-history-op-type-badge">
                {tr($localeStore, m.segments_history_multi_chapter_badge({ opLabel: editOpLabel(primary?.op_type), n: group.length }))}
            </span>
        {:else if item.type === 'revert-card'}
            <!-- no op badge -->
        {:else if primary}
            <span class="seg-history-op-type-badge">
                {tr($localeStore, editOpLabel(primary.op_type))}
            </span>
            {#each Object.entries(followUp) as [t, count]}
                <span class="seg-history-op-type-badge secondary">
                    {tr($localeStore, m.segments_history_followup_badge({ opLabel: editOpLabel(t), countSuffix: count > 1 ? ` \u00d7${count}` : '' }))}
                </span>
            {/each}
        {/if}

        {#each fixKinds as fk}
            <span class="seg-history-op-fix-kind">{fk}</span>
        {/each}

        {#if group.length > 0}
            {#each issueDelta.resolved as cat}
                <span class="seg-history-val-delta improved">&minus;{SHORT_LABELS[cat] || cat}</span>
            {/each}
            {#each issueDelta.introduced as cat}
                <span class="seg-history-val-delta regression">+{SHORT_LABELS[cat] || cat}</span>
            {/each}
        {/if}

        {#if item.isRevert}
            <span class="seg-history-batch-revert-badge">{revertedBadge}</span>
        {/if}

        {#if item.chapter != null}
            <span class="seg-history-batch-chapter">{surahOptionText(item.chapter, $localeStore)}</span>
        {/if}

        <span class="seg-history-batch-time">{batchDateLabel}</span>

        {#if $editingMode.kind !== 'view'}
            {#if item.isPending}
                <button
                    class="btn btn-sm seg-history-undo-btn"
                    use:editGate
                    on:click|stopPropagation={handleDiscardClick}
                >{discardButtonLabel}</button>
            {:else if mode === 'history' && item.batchId && !item.isRevert && primary?.op_type !== 'pipeline'}
                <button
                    class="btn btn-sm seg-history-undo-btn"
                    use:editGate
                    on:click|stopPropagation={handleUndoClick}
                    disabled={isUndoing}
                >{undoButtonLabel}</button>
            {/if}
        {/if}

        {#if mode === 'history' && item.batchId && !item.isRevert && primary?.op_type !== 'pipeline'}
            <GuideFlagButton chapter={item.chapter} batchId={item.batchId} group={flagGroup} />
        {/if}
    </div>

    {#if group.length > 0 || item.type === 'multi-chapter-card'}
        <div class="seg-history-batch-body">
            {#if item.type === 'strip-specials-card'}
                <!-- Deletion-group: one before card + (×N deleted) placeholder,
                     no arrow column (matches _renderSpecialDeleteGroup). -->
                <div class="seg-history-diff">
                    <div class="seg-history-before">
                        {#if stripSnap}
                            <SegmentRow
                                seg={snapToSeg(stripSnap, stripSnap.chapter ?? null)}
                                readOnly={true}
                                showPlayBtn={true}
                                mode="history"
                                instanceRole="history"
                                {previewCtx}
                            />
                        {/if}
                    </div>
                    {#if $isPhone}
                        <HistorySeparator before={group.length} after={0} />
                    {/if}
                    <div class="seg-history-after">
                        {#if canExpandStrip}
                            <button
                                type="button"
                                class="seg-history-deleted-toggle"
                                aria-expanded={stripExpanded}
                                on:click|stopPropagation={toggleStripExpanded}
                            >{stripExpanded
                                ? m.segments_history_deleted_toggle_expanded({ n: group.length })
                                : m.segments_history_deleted_toggle_collapsed({ n: group.length })}</button>
                        {:else}
                            <div class="seg-history-empty">{deletedPlaceholder}</div>
                        {/if}
                    </div>
                </div>
                {#if stripExpanded}
                    <div class="seg-history-deleted-detail">
                        {#each group as op (op.op_id)}
                            {@const detailSnap = (op.targets_before?.[0]) as HistorySnapshot | undefined}
                            {#if detailSnap}
                                <SegmentRow
                                    seg={snapToSeg(detailSnap, detailSnap.chapter ?? null)}
                                    readOnly={true}
                                    showChapter={true}
                                    showPlayBtn={true}
                                    mode="history"
                                    instanceRole="history"
                                    opId={op.op_id}
                                    {previewCtx}
                                />
                            {/if}
                        {/each}
                    </div>
                {/if}
            {:else if item.type === 'multi-chapter-card'}
                <div class="seg-history-chapter-list">
                    {m.segments_history_chapters_list_prefix({ list: (item.chapters || []).map((c) => surahOptionText(c, $localeStore)).join(', ') })}
                </div>
            {:else if group.length === 1 && primary}
                <HistoryOp
                    group={[primary]}
                    chapter={item.chapter}
                    batchId={item.batchId}
                    skipLabel={true}
                    {previewCtx}
                />
            {:else if group.length > 1}
                <HistoryOp
                    group={group}
                    chapter={item.chapter}
                    batchId={item.batchId}
                    skipLabel={true}
                    {previewCtx}
                />
            {/if}
        </div>
    {/if}
</div>
