/**
 * Notification card builders shared by the desktop rail and the phone
 * notifications page: the unified card shape, where a card navigates to, its
 * kind badge, and its body text.
 */
import type { UserNotification } from '../../../../lib/api/notifications';
import type { Announcement } from '../../../../lib/types/generated/schemas';
import * as m from '../../../../lib/paraglide/messages';
import { gotoSegments } from '../../../../lib/utils/goto-segments';
import { gotoTimestamps } from '../../../../lib/utils/goto-timestamps';
import { resolveDeliverySlug } from '../../stores/catalog-data';
import { announcements } from '../../stores/announcements.svelte';
import { openDetail } from '../../stores/dashboard-state';
import { notifications } from '../../stores/notifications.svelte';

/** Unified card shape so announcements + notifications render identically. */
export interface RailCard {
    key: string;
    title: string;
    body: string | null;
    badge: string | null;
    created_at: string;
    unseen: boolean;
    nav: { label: string; go: () => void } | null;
    /** The card's own action: dismiss (active) or restore (archive). */
    action: { kind: 'dismiss' | 'restore'; run: () => void };
}

function openReciter(n: UserNotification): void {
    if (!n.slug) return;
    const resolved = resolveDeliverySlug(n.slug);
    if (resolved) openDetail(resolved.reciter.reciter_id, n.slug);
}

/**
 * Where clicking a notification should take the user, with an explicit
 * label so the destination is transparent before they click.
 */
export function navTarget(n: UserNotification): { label: string; go: () => void } | null {
    const slug = n.slug;
    switch (n.event) {
        case 'request.received':
            return null; // informational — owner reviews from the Requests tab
        case 'reciter.marked_ready':
            return slug
                ? {
                      label: m.dashboard_notifs_nav_review_submission(),
                      go: () => gotoSegments(slug, { openMarkReadyReview: true }),
                  }
                : null;
        case 'reciter.alignment_completed':
        case 'reciter.claimed':
            return slug
                ? { label: m.dashboard_notifs_nav_review_in_segments(), go: () => gotoSegments(slug) }
                : null;
        case 'flag.reply':
        case 'flag.created':
        case 'flag.replied': {
            if (!slug) return null;
            const uid =
                typeof n.payload?.segment_uid === 'string' ? n.payload.segment_uid : undefined;
            return {
                label: m.dashboard_notifs_nav_open_flagged_segment(),
                go: () => gotoSegments(slug, { openFlagged: true, focusFlaggedUid: uid }),
            };
        }
        case 'ts.segment_failed': {
            const uid = typeof n.payload?.segment_uid === 'string' ? n.payload.segment_uid : '';
            const chapter = typeof n.payload?.chapter === 'number' ? n.payload.chapter : 0;
            if (!slug || !uid || !chapter) return null;
            return {
                label: m.dashboard_notifs_nav_open_failed_segment(),
                go: () => gotoSegments(slug, { focusSegment: { slug, chapter, uid } }),
            };
        }
        case 'ts_report.created':
        case 'ts_report.resolved':
        case 'ts_report.auto_resolved': {
            const verseKey =
                typeof n.payload?.verse_key === 'string' ? n.payload.verse_key : '';
            if (!slug || !verseKey) return null;
            return {
                label: m.dashboard_notifs_nav_view_flagged_verse(),
                go: () => gotoTimestamps(slug, verseKey),
            };
        }
        default:
            return slug && resolveDeliverySlug(slug)
                ? { label: m.dashboard_notifs_nav_view_reciter(), go: () => openReciter(n) }
                : null;
    }
}

/** A short type pill for a notification (the request kind, a flag/reply
 *  marker, or a "has notes" marker). Announcements carry none. */
function kindBadgeLabel(kind: unknown): string | null {
    switch (kind) {
        case 'existing_combo_edit':
            return m.dashboard_notifs_badge_edit_existing_combo();
        case 'existing_reciter_new_combo':
            return m.dashboard_notifs_badge_new_riwayah_style();
        case 'new_reciter':
            return m.dashboard_notifs_badge_new_reciter();
        default:
            return null;
    }
}

/** The reason a timestamps run could not time a segment (`ts_failures.REASONS`). */
function tsFailureBadge(reason: unknown): string {
    switch (reason) {
        case 'too_short':
            return m.dashboard_notifs_badge_ts_too_short();
        case 'words_dont_fit':
            return m.dashboard_notifs_badge_ts_words_dont_fit();
        case 'bad_reference':
            return m.dashboard_notifs_badge_ts_bad_reference();
        default:
            return m.dashboard_notifs_badge_ts_failed_other();
    }
}

export function cardBadge(n: UserNotification): string | null {
    switch (n.event) {
        case 'request.received':
            return kindBadgeLabel(n.payload?.kind);
        case 'reciter.marked_ready':
            return m.dashboard_notifs_badge_has_notes();
        case 'flag.created':
            return m.dashboard_notifs_badge_flag_comment();
        case 'flag.replied':
            return m.dashboard_notifs_badge_flag_reply();
        case 'ts_report.created':
            return m.dashboard_notifs_badge_timestamps_report();
        case 'ts_report.resolved':
        case 'ts_report.auto_resolved':
            return m.dashboard_notifs_badge_timestamps_resolved();
        case 'ts.segment_failed':
            return tsFailureBadge(n.payload?.reason);
        case 'shard.missing':
            return m.dashboard_notifs_badge_shard_missing();
        case 'upstream.changed':
            return m.dashboard_notifs_badge_upstream_changed();
        default:
            return null;
    }
}

/** Card body — for a timestamps report, identity-capable owners also see who
 *  reported it (appended from the payload). Everyone else sees the verse +
 *  category only. */
export function cardBody(n: UserNotification, showReporter: boolean): string | null {
    if (n.event === 'ts_report.created' && showReporter) {
        const login =
            typeof n.payload?.author_login === 'string' ? n.payload.author_login : null;
        const who = login ?? m.dashboard_notifs_reporter_anonymous();
        return n.body
            ? m.dashboard_notifs_reported_by_with_body({ body: n.body, who })
            : m.dashboard_notifs_reported_by({ who });
    }
    return n.body;
}

/** An owner announcement as a card (never archives; dismiss is local). */
export function announcementCard(a: Announcement): RailCard {
    return {
        key: `ann-${a.id}`,
        title: a.title,
        body: a.body ?? null,
        badge: null,
        created_at: a.created_at,
        unseen: announcements.isNew(a.id),
        nav: null,
        action: { kind: 'dismiss', run: () => announcements.dismiss(a.id) },
    };
}

/** A personal notification as a card — active (dismiss) or archived (restore). */
export function notificationCard(n: UserNotification, showReporter: boolean, archived = false): RailCard {
    return {
        key: `notif-${n.id}`,
        title: n.title,
        body: cardBody(n, showReporter),
        badge: cardBadge(n),
        created_at: n.created_at,
        unseen: !archived && !n.seen_at,
        nav: navTarget(n),
        action: archived
            ? { kind: 'restore', run: () => notifications.restore(n.id) }
            : { kind: 'dismiss', run: () => notifications.dismiss(n.id) },
    };
}

/** Newest first. */
export function byNewest(a: RailCard, b: RailCard): number {
    return a.created_at < b.created_at ? 1 : -1;
}
