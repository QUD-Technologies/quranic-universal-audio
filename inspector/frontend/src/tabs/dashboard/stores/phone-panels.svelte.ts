/**
 * Phone-only Dashboard panels opened from the catalog icon row.
 *
 * The notifications page is the same `NotificationsRail` instance the desktop
 * shows in the right column — it stays mounted (so its poll keeps the unread
 * badge live) and only re-presents itself as a full-screen page while
 * `notifs` is true.
 */
class PhonePanels {
    notifs = $state(false);
}

export const phonePanels = new PhonePanels();

/** Whether the notifications surface exists for this visitor at all: signed-in
 *  users, anyone while an announcement is live, or anyone allowed to sign up
 *  for email notifications (anonymous included). */
export function notificationsVisible(signedIn: boolean, activeAnnouncements: number, canEmail: boolean): boolean {
    return signedIn || activeAnnouncements > 0 || canEmail;
}
