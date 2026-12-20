<script lang="ts">
    /**
     * UsersPhoneList — the Users table as phone cards: avatar · @login · role,
     * then reviews / requests and last activity, then the active claim when
     * there is one. Tapping a card opens the full-screen user detail.
     * (Admin chrome is English-only for now.)
     */
    import Avatar from '../../../../lib/components/Avatar.svelte';
    import type { AdminUserRow } from '../../../../lib/types/generated/schemas';
    import { compactAgo, daysSince } from '../../../../lib/utils/admin-format';

    /** A claim untouched this long reads as stalled (same as the table). */
    const STALL_DAYS = 7;

    let { rows, onselect }: { rows: AdminUserRow[]; onselect: (_hfUserId: string) => void } = $props();

    function stalled(row: AdminUserRow): boolean {
        if (!row.active_claim) return false;
        const d = daysSince(row.last_activity);
        return d != null && d >= STALL_DAYS;
    }
</script>

<ul class="upl">
    {#each rows as row (row.hf_user_id)}
        {@const role = row.role ?? 'contributor'}
        <li>
            <button type="button" class="card" onclick={() => onselect(row.hf_user_id)}>
                <Avatar login={row.login} role={row.role} />
                <span class="body">
                    <span class="line">
                        <span class="login">@{row.login ?? row.hf_user_id}</span>
                        {#if role !== 'contributor'}<span class="role {role}">{role}</span>{/if}
                        <span class="ago" class:stale={stalled(row)}>{compactAgo(row.last_activity)}</span>
                    </span>
                    <span class="stats">
                        <span class:zero={!row.reviews}><b>{row.reviews ?? 0}</b> reviews</span>
                        <span class:zero={!row.requests}><b>{row.requests ?? 0}</b> requests</span>
                    </span>
                    {#if row.active_claim}
                        <span class="claim">
                            <span class="slug">{row.active_claim.slug}</span>
                            {#if row.active_claim.marked_ready}
                                <span class="pill ready">Marked ready</span>
                            {:else}
                                <span class="pill under-review">Under review</span>
                            {/if}
                        </span>
                    {/if}
                </span>
            </button>
        </li>
    {/each}
</ul>

<style>
    .upl {
        list-style: none;
        margin: 0;
        padding: var(--s-2) var(--s-4) var(--s-4);
        display: flex;
        flex-direction: column;
        gap: var(--s-2);
    }
    .card {
        width: 100%;
        display: flex;
        align-items: flex-start;
        gap: var(--s-3);
        padding: var(--s-3);
        font: inherit;
        text-align: start;
        color: inherit;
        background: var(--panel);
        border: 1px solid var(--border-quiet);
        border-radius: var(--r-3);
        cursor: pointer;
    }
    .card:active { border-color: var(--accent); }
    .body {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    .line {
        display: flex;
        align-items: baseline;
        gap: var(--s-2);
        min-width: 0;
    }
    .login {
        min-width: 0;
        overflow-wrap: anywhere;
        font-size: var(--fs-row);
        font-weight: 500;
        color: var(--text-primary);
    }
    .role {
        flex: none;
        padding: 1px 6px;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: var(--role-blue);
        background: color-mix(in oklch, var(--role-blue) 14%, transparent);
        border-radius: var(--r-1);
    }
    .role.owner { color: var(--accent); background: var(--accent-tint); }
    .ago {
        flex: none;
        margin-inline-start: auto;
        font-size: var(--fs-meta);
        color: var(--text-muted);
        font-variant-numeric: tabular-nums;
    }
    .ago.stale { color: var(--state-error-fg); }
    .ago.stale::after { content: ' ⚠'; font-size: 10px; }
    .stats {
        display: flex;
        gap: var(--s-3);
        font-size: var(--fs-meta);
        color: var(--text-muted);
    }
    .stats b {
        font-family: var(--font-mono);
        font-weight: 500;
        color: var(--text-primary);
        font-variant-numeric: tabular-nums;
    }
    .stats .zero b { color: var(--text-faint); }
    .claim {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--s-2);
    }
    .slug {
        min-width: 0;
        overflow-wrap: anywhere;
        font-family: var(--font-mono);
        font-size: 11px;
        color: var(--text-secondary);
    }
    .pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 1px 8px;
        font-size: 11px;
        border-radius: 999px;
    }
    .pill::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
    .pill.under-review { color: var(--state-under-review-fg); background: var(--state-under-review-bg); }
    .pill.ready { color: var(--state-published-fg); background: var(--state-published-bg); }
</style>
