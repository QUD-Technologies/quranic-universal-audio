/**
 * Mushaf full screen — the book alone, the footer a hover away.
 *
 * Entering hides the app header (`html.mushaf-full`) and asks the browser for
 * real full screen. If the browser refuses (no user gesture, iframe policy),
 * the chrome still hides: the mushaf just scales to the window.
 *
 * A moment later the shell footer docks (`html.mushaf-dock`): it slides off
 * the bottom and the book grows into its space. A small handle pinned at the
 * bottom brings it back, overlaid on the book (`html.mushaf-dock-open`); it
 * slides away again once the pointer has left it for a moment and nothing in
 * it is in use (focus, an open drop-up, a verse being picked). Phones have
 * no handle: a tap on the page wakes the footer (MushafView). On a touch-only
 * device the footer slides away a few seconds after the last touch on it,
 * unless a picker, sheet or dialog is open.
 *
 * Leaving the browser's full screen (Esc) leaves the mode too.
 *
 * OS / browser full screen (F11, the window's maximise-to-full-screen, the
 * browser menu) takes the same path: F11 is intercepted into `toggle()`, and
 * any other way the window goes full screen enters the mode without asking
 * the Fullscreen API; the window leaving full screen leaves it.
 */

const FULL_CLASS = 'mushaf-full';
const DOCK_CLASS = 'mushaf-dock';
const OPEN_CLASS = 'mushaf-dock-open';
const PLAYER_SELECTOR = '.player';
/** Footer stays up this long after entering, then docks. */
const DOCK_DELAY_MS = 1200;
/** Revealed footer hides this long after the pointer leaves it. */
const HIDE_DELAY_MS = 1200;
/** Touch has no "pointer left": the woken footer stays this long after the last touch on it. */
const TOUCH_HIDE_DELAY_MS = 3000;
const DISPLAY_FULL_QUERY = '(display-mode: fullscreen)';
const FINE_POINTER_QUERY = '(any-pointer: fine)';

class MushafFullscreen {
    on = $state(false);
    /** Footer slid away; the book owns its space. */
    docked = $state(false);
    /** Docked footer brought back over the book. */
    revealed = $state(false);

    private listening = false;
    private dockTimer: ReturnType<typeof setTimeout> | null = null;
    private hideTimer: ReturnType<typeof setTimeout> | null = null;
    private player: HTMLElement | null = null;
    /** Mode entered because the window itself went full screen. */
    private osDriven = false;
    /** User left the mode while the window stayed full screen: don't re-enter. */
    private osSuppressed = false;
    private displayQuery: MediaQueryList | null = null;

    toggle(): void {
        if (this.on) this.exit();
        else this.enter();
    }

    enter(): void {
        if (this.on) return;
        this.listen();
        this.on = true;
        this.osSuppressed = false;
        document.documentElement.classList.add(FULL_CLASS);
        this.dockTimer = setTimeout(() => this.dock(), DOCK_DELAY_MS);
        if (this.windowFull()) return; // already full screen — nothing to ask for
        const req = document.documentElement.requestFullscreen?.bind(document.documentElement);
        req?.().catch((e: unknown) => {
            // Chrome-less mode still applies; only the screen takeover failed.
            console.warn('Mushaf: browser full screen refused', e);
        });
    }

    exit(): void {
        if (!this.on) return;
        this.clearTimers();
        this.detachPlayer();
        this.on = false;
        this.docked = false;
        this.revealed = false;
        if (this.windowFull()) this.osSuppressed = true;
        this.osDriven = false;
        document.documentElement.classList.remove(FULL_CLASS, DOCK_CLASS, OPEN_CLASS);
        if (document.fullscreenElement) {
            document.exitFullscreen().catch((e: unknown) => console.warn('Mushaf: exit full screen failed', e));
        }
    }

    /** Bring the docked footer up over the book. */
    reveal(): void {
        if (!this.docked) return;
        if (this.hideTimer) clearTimeout(this.hideTimer);
        this.hideTimer = null;
        this.revealed = true;
        document.documentElement.classList.add(OPEN_CLASS);
        // Arm the hide check now: a pointer that never moves onto the footer
        // never fires its mouseleave. The check re-arms while it's in use.
        this.scheduleHide();
    }

    /** Slide the footer away once it's been left alone for a moment. */
    scheduleHide(): void {
        if (!this.docked || !this.revealed) return;
        if (this.hideTimer) clearTimeout(this.hideTimer);
        this.hideTimer = setTimeout(() => {
            this.hideTimer = null;
            if (this.footerBusy()) this.scheduleHide();
            else {
                this.revealed = false;
                document.documentElement.classList.remove(OPEN_CLASS);
            }
        }, this.touchOnly() ? TOUCH_HIDE_DELAY_MS : HIDE_DELAY_MS);
    }

    private dock(): void {
        this.dockTimer = null;
        if (!this.on) return;
        this.attachPlayer();
        this.docked = true;
        document.documentElement.classList.add(DOCK_CLASS);
    }

    /** Something in the footer is in use: hovered, focused, a drop-up open, a verse being picked. */
    private footerBusy(): boolean {
        const p = this.player;
        if (!p) return false;
        // Touch: `:hover` and focus stick to the last tapped button, so only an
        // open picker, sheet or dialog keeps the footer up; each touch re-arms the timer.
        if (this.touchOnly()) {
            return !!p.querySelector('[aria-expanded="true"]')
                || !!document.querySelector('[role="dialog"][aria-modal="true"]');
        }
        const active = document.activeElement;
        return p.matches(':hover')
            || (!!active && active !== document.body && p.contains(active))
            || !!p.querySelector('[aria-expanded="true"]');
    }

    private touchOnly(): boolean {
        return !window.matchMedia?.(FINE_POINTER_QUERY).matches;
    }

    private readonly onEnter = (): void => this.reveal();
    private readonly onLeave = (): void => this.scheduleHide();

    private attachPlayer(): void {
        this.player = document.querySelector<HTMLElement>(PLAYER_SELECTOR);
        this.player?.addEventListener('mouseenter', this.onEnter);
        this.player?.addEventListener('mouseleave', this.onLeave);
        this.player?.addEventListener('focusout', this.onLeave);
        this.player?.addEventListener('pointerdown', this.onEnter);
    }

    private detachPlayer(): void {
        this.player?.removeEventListener('mouseenter', this.onEnter);
        this.player?.removeEventListener('mouseleave', this.onLeave);
        this.player?.removeEventListener('focusout', this.onLeave);
        this.player?.removeEventListener('pointerdown', this.onEnter);
        this.player = null;
    }

    private clearTimers(): void {
        if (this.dockTimer) clearTimeout(this.dockTimer);
        if (this.hideTimer) clearTimeout(this.hideTimer);
        this.dockTimer = null;
        this.hideTimer = null;
    }

    /** Follow the window's own full screen while the view is mounted. Returns the detach. */
    attachWindow(): () => void {
        this.displayQuery = window.matchMedia?.(DISPLAY_FULL_QUERY) ?? null;
        this.displayQuery?.addEventListener('change', this.onWindowChange);
        window.addEventListener('resize', this.onWindowChange);
        this.onWindowChange();
        return () => {
            this.displayQuery?.removeEventListener('change', this.onWindowChange);
            window.removeEventListener('resize', this.onWindowChange);
            this.displayQuery = null;
            this.osSuppressed = false;
        };
    }

    /** The window fills the screen without the Fullscreen API (F11, OS full screen). */
    windowFull(): boolean {
        if (document.fullscreenElement) return false;
        if (this.displayQuery?.matches) return true;
        // The size test only means "F11 / OS full screen" with a mouse: a
        // touch device's window commonly fills its screen already.
        if (!window.matchMedia?.(FINE_POINTER_QUERY).matches) return false;
        return window.innerWidth >= screen.width && window.innerHeight >= screen.height;
    }

    private readonly onWindowChange = (): void => {
        const full = this.windowFull();
        if (!full) {
            this.osSuppressed = false;
            if (this.osDriven && this.on) this.exit();
            return;
        }
        if (this.on || this.osSuppressed) return;
        this.enter();
        this.osDriven = true;
    };

    private listen(): void {
        if (this.listening) return;
        this.listening = true;
        document.addEventListener('fullscreenchange', () => {
            if (!document.fullscreenElement && this.on) this.exit();
        });
    }
}

export const mushafFullscreen = new MushafFullscreen();
