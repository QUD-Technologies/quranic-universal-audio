/**
 * "My Notifications" rail store (Svelte 5 runes).
 *
 * Holds the signed-in user's active + archived notifications, the unread
 * badge count, and the rail's Active/Archive view toggle. Polls the active
 * list on a visibility-aware 30s cadence (matching the activity rail);
 * opening the active list server-side marks it seen, so the badge clears.
 *
 * Dismiss/restore are optimistic (move between active⇄archived immediately,
 * roll back on error) — mirroring the activity rail's delete affordance.
 */

import {
    dismissNotification,
    fetchArchivedNotifications,
    fetchNotifications,
    restoreNotification,
    type UserNotification,
} from '../../../lib/api/notifications';
import { LS_KEYS } from '../../../lib/utils/constants';
import { visiblePoll } from '../../../lib/utils/visible-poll';

export type NotificationsView = 'active' | 'archive';

/** Consecutive failed poll ticks tolerated before the rail surfaces an error.
 *  A single transient 5xx (the Space proxy momentarily can't reach the single
 *  worker) shouldn't replace a populated rail with an error banner. */
const POLL_ERROR_TOLERANCE = 3;

class NotificationsStore {
    active = $state<UserNotification[]>([]);
    archived = $state<UserNotification[]>([]);
    unread = $state(0);
    view = $state<NotificationsView>('active');
    loading = $state(true);
    error = $state<string | null>(null);
    archivedLoaded = $state(false);

    /** Phone badge. The server marks the list seen on every poll (the desktop
     *  rail is always on screen, so that is "seen"); a phone shows the list
     *  only on its own page. Ids that arrive unseen stay counted here — and
     *  survive a reload — until the phone page is opened (`acknowledge`). */
    unopenedIds = $state<number[]>(loadIds());
    unopened = $derived(this.unopenedIds.filter((id) => this.active.some((n) => n.id === id)).length);

    #teardown: (() => void) | null = null;
    #errorStreak = 0;

    /** Begin the visibility-aware poll of the active list. Idempotent. */
    start(): void {
        if (this.#teardown) return;
        this.#errorStreak = 0;
        this.#teardown = visiblePoll<{ notifications: UserNotification[]; unread: number }>({
            intervalMs: 30_000,
            fetcher: (signal) => fetchNotifications(signal),
            onResult: (page) => {
                this.#errorStreak = 0;
                this.active = page.notifications;
                this.unread = page.unread;
                this.#trackUnopened(page.notifications);
                this.loading = false;
                this.error = null;
            },
            onError: (e) => {
                this.#errorStreak += 1;
                this.loading = false;
                // Swallow a transient blip while the rail still has content;
                // only surface once we've never loaded or failures persist.
                if (this.active.length === 0 || this.#errorStreak >= POLL_ERROR_TOLERANCE) {
                    this.error = (e as Error).message ?? 'Failed to load notifications';
                }
            },
        });
    }

    /** The phone notifications page is open: everything listed is now seen. */
    acknowledge(): void {
        if (this.unopenedIds.length === 0) return;
        this.unopenedIds = [];
        saveIds([]);
    }

    #trackUnopened(list: UserNotification[]): void {
        const fresh = list.filter((n) => !n.seen_at && !this.unopenedIds.includes(n.id)).map((n) => n.id);
        const live = new Set(list.map((n) => n.id));
        const next = [...this.unopenedIds.filter((id) => live.has(id)), ...fresh];
        if (next.length === this.unopenedIds.length && fresh.length === 0) return;
        this.unopenedIds = next;
        saveIds(next);
    }

    stop(): void {
        this.#teardown?.();
        this.#teardown = null;
    }

    setView(v: NotificationsView): void {
        this.view = v;
        if (v === 'archive' && !this.archivedLoaded) void this.loadArchived();
    }

    async loadArchived(): Promise<void> {
        try {
            const r = await fetchArchivedNotifications();
            this.archived = r.notifications;
            this.archivedLoaded = true;
        } catch (e) {
            this.error = (e as Error).message ?? 'Failed to load archive';
        }
    }

    /** Archive one active notification (optimistic; rolls back on error). */
    async dismiss(id: number): Promise<void> {
        const idx = this.active.findIndex((n) => n.id === id);
        if (idx === -1) return;
        const item = this.active[idx]!;
        this.active = [...this.active.slice(0, idx), ...this.active.slice(idx + 1)];
        try {
            await dismissNotification(id);
            if (this.archivedLoaded) {
                this.archived = [{ ...item, dismissed_at: new Date().toISOString() }, ...this.archived];
            }
        } catch (e) {
            this.active = [...this.active.slice(0, idx), item, ...this.active.slice(idx)];
            this.error = (e as Error).message ?? 'Failed to dismiss';
        }
    }

    /** Restore one archived notification back to active (optimistic). */
    async restore(id: number): Promise<void> {
        const idx = this.archived.findIndex((n) => n.id === id);
        if (idx === -1) return;
        const item = this.archived[idx]!;
        this.archived = [...this.archived.slice(0, idx), ...this.archived.slice(idx + 1)];
        try {
            await restoreNotification(id);
            this.active = [{ ...item, dismissed_at: null }, ...this.active];
        } catch (e) {
            this.archived = [...this.archived.slice(0, idx), item, ...this.archived.slice(idx)];
            this.error = (e as Error).message ?? 'Failed to restore';
        }
    }
}

function loadIds(): number[] {
    try {
        const raw = localStorage.getItem(LS_KEYS.PHONE_UNOPENED_NOTIFS);
        const ids: unknown = raw ? JSON.parse(raw) : [];
        return Array.isArray(ids) ? ids.filter((x): x is number => typeof x === 'number') : [];
    } catch {
        return [];
    }
}

function saveIds(ids: number[]): void {
    try {
        localStorage.setItem(LS_KEYS.PHONE_UNOPENED_NOTIFS, JSON.stringify(ids));
    } catch {
        /* storage blocked — the badge just won't survive a reload */
    }
}

export const notifications = new NotificationsStore();
