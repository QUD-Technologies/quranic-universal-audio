<script lang="ts">
    /**
     * PhoneTaskActions — the Segments phone footer's claim lifecycle, at the
     * end of the transport row: Claim; once claimed, Ready + Unclaim; once
     * marked ready, a ✓ button that is the quality drop-up (Unclaim is gone).
     *
     * Text labels when the row has room, icons when it is tight; when even the
     * icons do not fit, Unclaim moves into ⋯ (`unclaimInMore`) and the rest
     * goes back to text if that fits. The room is the
     * row minus its other cells at their natural widths, so a decision never
     * feeds back into its own input.
     */
    import type { ReciterTask } from '../../../../lib/api/reciter-task';
    import { clickOutside } from '../../../../lib/actions/click-outside';
    import { claimVisible } from '../../../../lib/components/ClaimButton.svelte';
    import MobileIcon from '../../../../lib/components/mobile/MobileIcon.svelte';
    import type { MobileIconName } from '../../../../lib/components/mobile/MobileIcon.svelte';
    import { i18n } from '../../../../lib/i18n/locale.svelte';
    import * as m from '../../../../lib/paraglide/messages';
    import { openClaimConfirm } from '../../../../lib/stores/claim-confirm-modal';
    import { currentUser } from '../../../../lib/stores/current-user';
    import type { QualityStatus } from '../../../../lib/types/generated/schemas';
    import { QUALITY_ORDER, qualityHint, qualityLabel } from '../../../../lib/utils/quality-status';
    import { saveQualityStatus } from './quality-save';

    /** Icon-form button width — the transport row's 44px cells. */
    const ICON_PX = 44;

    let {
        slug,
        task,
        busy,
        onClaimed,
        onMarkReady,
        onUnclaim,
        onQualityChanged,
        unclaimInMore = $bindable(false),
    }: {
        slug: string;
        task: ReciterTask | null;
        busy: boolean;
        onClaimed: () => void;
        onMarkReady: () => void;
        onUnclaim: () => void;
        onQualityChanged: () => void;
        unclaimInMore?: boolean;
    } = $props();

    type Kind = 'claim' | 'ready' | 'unclaim' | 'quality';

    const marked = $derived(!!task?.row.marked_ready);
    const current = $derived((task?.row.quality_status ?? null) as QualityStatus | null);
    const canSet = $derived(task?.predicates.can_set_quality_status ?? false);
    const canClear = $derived(task?.predicates.can_clear_quality_status ?? false);
    const kinds = $derived.by((): Kind[] => {
        if (!task) return [];
        if (marked) return ['quality'];
        const out: Kind[] = [];
        if (claimVisible($currentUser, task, slug)) out.push('claim');
        if (task.predicates.can_mark_ready) out.push('ready');
        if (task.predicates.can_release) out.push('unclaim');
        return out;
    });

    const t = $derived((i18n.locale, {
        claim: m.common_claim_button_label(),
        ready: m.segments_mobile_ready(),
        markReady: m.segments_footer_mark_ready_button(),
        unclaim: m.segments_footer_unclaim_button(),
        quality: current ? qualityLabel(current) : m.segments_mobile_ready(),
        qualityTitle: canSet ? m.common_quality_select_title() : m.common_quality_locked_title(),
        clear: m.common_quality_clear(),
    }));
    const ICONS: Record<Kind, MobileIconName> = { claim: 'claim', ready: 'check', unclaim: 'unclaim', quality: 'check' };

    // ── Fit: text → icons → icons with Unclaim in ⋯ ────────────────────────
    let rootEl: HTMLElement | undefined = $state();
    let measureEl: HTMLElement | undefined = $state();
    let room = $state(Infinity);
    let textWidths = $state<Partial<Record<Kind, number>>>({});

    /** The row's width minus every other cell at its natural width. */
    function measureRoom(): void {
        const row = rootEl?.parentElement;
        if (!row || !rootEl) return;
        const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
        let used = 0;
        for (const el of row.children) {
            const cell = el as HTMLElement;
            if (cell === rootEl || getComputedStyle(cell).position === 'fixed' || !cell.offsetWidth) continue;
            const inner = cell.querySelector<HTMLElement>('button') ?? cell;
            used += Math.max(cell.offsetWidth, inner.scrollWidth + (inner.offsetWidth - inner.clientWidth)) + gap;
        }
        room = row.clientWidth - used;
    }
    function measureText(): void {
        if (!measureEl) return;
        const out: Partial<Record<Kind, number>> = {};
        for (const el of measureEl.querySelectorAll<HTMLElement>('[data-kind]')) out[el.dataset.kind as Kind] = el.offsetWidth;
        textWidths = out;
    }
    const gapPx = $derived(rootEl ? parseFloat(getComputedStyle(rootEl).columnGap) || 0 : 0);
    function total(list: Kind[], width: (k: Kind) => number): number {
        return list.reduce((s, k) => s + width(k), 0) + gapPx * Math.max(0, list.length - 1);
    }
    const textFits = (list: Kind[]): boolean => total(list, (k) => textWidths[k] ?? Infinity) <= room;
    const fit = $derived.by(() => {
        if (textFits(kinds)) return { icons: false, dropUnclaim: false };
        if (total(kinds, () => ICON_PX) <= room || !kinds.includes('unclaim')) return { icons: true, dropUnclaim: false };
        return { icons: !textFits(kinds.filter((k) => k !== 'unclaim')), dropUnclaim: true };
    });
    const shown = $derived(fit.dropUnclaim ? kinds.filter((k) => k !== 'unclaim') : kinds);
    $effect(() => { unclaimInMore = fit.dropUnclaim; });

    $effect(() => {
        const row = rootEl?.parentElement;
        if (!row) return;
        const ro = new ResizeObserver(measureRoom);
        const watch = (): void => {
            ro.disconnect();
            ro.observe(row);
            // observe() reports once after layout — no forced layout here.
            for (const el of row.children) if (el !== rootEl) ro.observe(el);
        };
        watch();
        const mo = new MutationObserver(watch);
        mo.observe(row, { childList: true });
        return () => { ro.disconnect(); mo.disconnect(); };
    });
    $effect(() => {
        void t;
        void kinds;
        measureText();
    });

    // ── Actions ──────────────────────────────────────────────────────────
    let menuOpen = $state(false);
    let saving = $state(false);
    const qualityEditable = $derived(canSet || canClear);

    function act(kind: Kind): void {
        if (kind === 'claim') openClaimConfirm(slug, { onClaimed });
        else if (kind === 'ready') onMarkReady();
        else if (kind === 'unclaim') onUnclaim();
        else if (qualityEditable) menuOpen = !menuOpen;
    }
    async function pick(next: QualityStatus | null): Promise<void> {
        menuOpen = false;
        if (next === current) return;
        saving = true;
        if (await saveQualityStatus(slug, next)) onQualityChanged();
        saving = false;
    }
    function label(kind: Kind): string {
        if (kind === 'ready') return t.ready;
        return t[kind];
    }
    function aria(kind: Kind): string {
        if (kind === 'ready') return t.markReady;
        if (kind === 'quality') return `${t.qualityTitle}: ${t.quality}`;
        return t[kind];
    }
</script>

{#snippet body(kind: Kind, icons: boolean)}
    {#if kind === 'quality' || icons}<MobileIcon name={ICONS[kind]} size={kind === 'quality' && !icons ? 16 : 20} />{/if}
    {#if !icons}<span class="lbl">{label(kind)}</span>{/if}
    {#if kind === 'quality' && !icons && qualityEditable}<span class="caret" aria-hidden="true">▴</span>{/if}
{/snippet}

{#if kinds.length}
    <div class="tasks" bind:this={rootEl} use:clickOutside={() => (menuOpen = false)}>
        {#each shown as kind (kind)}
            <button
                type="button"
                class="task {kind} {kind === 'quality' ? (current ?? 'unrated') : ''}"
                class:icon={fit.icons}
                disabled={busy || saving || (kind === 'quality' && !qualityEditable)}
                aria-label={aria(kind)}
                title={aria(kind)}
                aria-haspopup={kind === 'quality' ? 'menu' : undefined}
                aria-expanded={kind === 'quality' ? menuOpen : undefined}
                onclick={() => act(kind)}
            >{@render body(kind, fit.icons)}</button>
        {/each}
        {#if menuOpen}
            <div class="menu" role="menu">
                {#each QUALITY_ORDER as status (status)}
                    <button type="button" role="menuitemradio" aria-checked={status === current}
                        class="opt {status}" disabled={!canSet} title={qualityHint(status)}
                        onclick={() => pick(status)}>{(i18n.locale, qualityLabel(status))}</button>
                {/each}
                {#if current !== null && canClear}
                    <button type="button" role="menuitem" class="opt clear" onclick={() => pick(null)}>{t.clear}</button>
                {/if}
            </div>
        {/if}
        <span class="measure" bind:this={measureEl} aria-hidden="true">
            {#each kinds as kind (kind)}<span class="task {kind}" data-kind={kind}>{@render body(kind, false)}</span>{/each}
        </span>
    </div>
{/if}

<style>
    .tasks {
        position: relative;
        flex: 1 0 auto;
        display: flex;
        justify-content: flex-end;
        gap: 8px;
    }
    .task {
        box-sizing: border-box;
        height: 44px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        padding: 0 12px;
        font: inherit;
        font-size: var(--fs-meta);
        font-weight: 600;
        white-space: nowrap;
        color: var(--text-secondary);
        background: transparent;
        border: 1px solid var(--border-quiet);
        border-radius: var(--r-2);
        cursor: pointer;
    }
    .task.icon {
        width: 44px;
        padding: 0;
    }
    .task:disabled { opacity: 0.55; cursor: default; }
    .task.claim {
        color: var(--accent-fg);
        background: var(--accent);
        border-color: var(--accent);
    }
    .task.ready {
        color: var(--accent);
        border-color: var(--accent-border);
    }
    /* Marked ready: violet — a state colour no rating uses, so a ready but
       unrated delivery never reads as Clean. Unrated carries a dot asking
       for the rating; a rating then colours the ✓ (icon) or its label. */
    .task.quality {
        position: relative;
        color: var(--state-available-fg);
        background: color-mix(in oklch, var(--state-available-fg) 14%, transparent);
        border-color: var(--state-available-fg);
    }
    .task.quality:disabled { opacity: 1; }
    .task.quality.unrated::after {
        content: '';
        position: absolute;
        top: 5px;
        inset-inline-end: 5px;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--state-available-fg);
    }
    .task.quality.clean .lbl,
    .task.quality.icon.clean { color: var(--ok-fg); border-color: var(--ok-fg); }
    .task.quality.almost_clean .lbl,
    .task.quality.icon.almost_clean { color: var(--warn-fg); border-color: var(--warn-fg); }
    .task.quality.needs_work .lbl,
    .task.quality.icon.needs_work { color: var(--bad-fg); border-color: var(--bad-fg); }
    .caret { font-size: 10px; opacity: 0.8; }
    .menu {
        position: absolute;
        bottom: calc(100% + 8px);
        right: 0;
        z-index: 20;
        display: flex;
        flex-direction: column;
        min-width: 160px;
        padding: 4px;
        background: var(--panel);
        border: 1px solid var(--border-default);
        border-radius: var(--r-3);
        box-shadow: var(--shadow-pop, 0 8px 24px rgb(0 0 0 / 0.35));
    }
    .opt {
        min-height: 44px;
        padding: 0 12px;
        font: inherit;
        text-align: start;
        color: var(--text-primary);
        background: transparent;
        border: 0;
        border-radius: var(--r-2);
        cursor: pointer;
    }
    .opt[aria-checked='true'] { background: var(--panel-2); }
    .opt.clean { color: var(--ok-fg); }
    .opt.almost_clean { color: var(--warn-fg); }
    .opt.needs_work { color: var(--bad-fg); }
    .opt.clear { color: var(--text-muted); }
    .opt:disabled { opacity: 0.5; cursor: default; }
    .measure {
        position: absolute;
        visibility: hidden;
        pointer-events: none;
        inset-inline-start: 0;
        top: 0;
        display: flex;
        gap: 8px;
    }
</style>
