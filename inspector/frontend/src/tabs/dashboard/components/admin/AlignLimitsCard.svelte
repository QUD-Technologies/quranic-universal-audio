<script lang="ts">
    /**
     * Owner-set align budget for maintainers (the owner is exempt): GPU runs per
     * 24 h, CPU runs at once and reciters per CPU batch. Lives at the top of the Permissions tab.
     */
    import { untrack } from 'svelte';

    import { setAlignLimits } from '../../../../lib/api/admin-permissions';
    import * as m from '../../../../lib/paraglide/messages';
    import type { AlignLimits } from '../../../../lib/types/generated/schemas';

    let { limits }: { limits: AlignLimits } = $props();

    // The inputs start from the loaded values, then hold the owner's edits.
    const initial = untrack(() => ({ ...limits }));
    let gpu = $state(initial.gpu_runs_per_day);
    let cpu = $state(initial.cpu_concurrent);
    let batch = $state(initial.cpu_batch_max);
    let saved = $state(initial);
    let busy = $state(false);
    let error = $state<string | null>(null);

    const dirty = $derived(
        gpu !== saved.gpu_runs_per_day || cpu !== saved.cpu_concurrent || batch !== saved.cpu_batch_max,
    );

    async function save(): Promise<void> {
        busy = true;
        error = null;
        try {
            saved = await setAlignLimits({
                gpu_runs_per_day: gpu,
                cpu_concurrent: cpu,
                cpu_batch_max: batch,
            });
        } catch (e) {
            error = (e as Error).message;
        } finally {
            busy = false;
        }
    }
</script>

<section class="limits">
    <h3 class="title">{m.dashboard_admin_align_limits_title()}</h3>
    <p class="hint">{m.dashboard_admin_align_limits_hint()}</p>
    <div class="row">
        <label>
            <span>{m.dashboard_admin_align_limits_gpu()}</span>
            <input type="number" min="0" max="50" step="1" bind:value={gpu} />
        </label>
        <label>
            <span>{m.dashboard_admin_align_limits_cpu()}</span>
            <input type="number" min="1" max="10" step="1" bind:value={cpu} />
        </label>
        <label>
            <span>{m.dashboard_admin_align_limits_batch()}</span>
            <input type="number" min="1" max="50" step="1" bind:value={batch} />
        </label>
        <button type="button" class="save" disabled={!dirty || busy} onclick={save}>
            {m.dashboard_admin_align_limits_save()}
        </button>
    </div>
    {#if error}<p class="err" role="alert">{error}</p>{/if}
</section>

<style>
    .limits {
        padding: var(--s-4) var(--s-5) 0;
    }
    .title {
        margin: 0 0 var(--s-1);
        font-size: var(--fs-meta);
        font-weight: 600;
        color: var(--text-secondary);
    }
    .hint {
        margin: 0 0 var(--s-3);
        font-size: var(--fs-meta);
        color: var(--text-muted);
        max-width: 70ch;
    }
    .row {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: var(--s-4);
    }
    label {
        display: flex;
        flex-direction: column;
        gap: var(--s-1);
        font-size: var(--fs-meta);
        color: var(--text-muted);
    }
    input {
        width: 6rem;
        padding: var(--s-1) var(--s-2);
        background: var(--surface-sunken);
        color: var(--text-primary);
        border: 1px solid var(--border-default);
        border-radius: var(--r-2);
    }
    .save {
        padding: var(--s-1) var(--s-3);
        border-radius: var(--r-2);
        border: 1px solid var(--border-default);
        background: var(--surface-sunken);
        color: var(--text-primary);
        cursor: pointer;
    }
    .save:disabled {
        opacity: 0.5;
        cursor: default;
    }
    .err {
        margin: var(--s-2) 0 0;
        font-size: var(--fs-meta);
        color: var(--state-error-fg);
    }
</style>
