/**
 * Phone header — one row, falling back a step only when the row really
 * overflows. Steps, best first (CSS reads `data-fit` on the header):
 *   0  language + theme buttons, the active tab named
 *   1  the combined language/theme button, the active tab named
 *   2  language + theme buttons, three tab icons
 *   3  as 2, the profile as its avatar alone
 *   4  as 3 with the combined button
 * Each refit tries the steps in order against the real row and keeps the
 * first that fits, so a step never depends on the one it replaces.
 */
export const HEADER_FIT_STEPS = 5;

export interface HeaderFitParams {
    /** False off phones: the attribute is cleared and nothing is measured. */
    enabled: boolean;
    /** Anything whose change resizes the row's content (active tab, locale, user). */
    key: string;
}

function fits(row: HTMLElement): boolean {
    return row.scrollWidth <= row.clientWidth;
}

export function headerFit(node: HTMLElement, params: HeaderFitParams) {
    let enabled = params.enabled;
    let frame = 0;

    function refit(): void {
        cancelAnimationFrame(frame);
        if (!enabled) {
            delete node.dataset.fit;
            return;
        }
        for (let step = 0; step < HEADER_FIT_STEPS; step++) {
            node.dataset.fit = String(step);
            if (fits(node)) return;
        }
    }
    const schedule = (): void => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(refit);
    };

    // Width changes, and text changes inside (a login arriving, a locale switch).
    const ro = new ResizeObserver(schedule);
    ro.observe(node);
    const mo = new MutationObserver(schedule);
    mo.observe(node, { childList: true, characterData: true, subtree: true });
    void document.fonts?.ready.then(schedule);
    refit();

    return {
        update(next: HeaderFitParams): void {
            enabled = next.enabled;
            schedule();
        },
        destroy(): void {
            cancelAnimationFrame(frame);
            ro.disconnect();
            mo.disconnect();
        },
    };
}
