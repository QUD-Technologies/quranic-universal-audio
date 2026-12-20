/**
 * Viewport class stores — the one place JS learns which layout tier is live.
 *
 * CSS owns layout through the same breakpoints (`@media (max-width: 640px)` /
 * `(max-width: 900px)`); these stores exist only for markup that genuinely
 * differs per tier (the phone card's icon row, the ⋯ sheet, the phone ref
 * editor). Keep the numbers in lockstep with the CSS media queries.
 */
import { readable, type Readable } from 'svelte/store';

/** Phone layout: full mobile redesign. */
export const PHONE_MAX_PX = 640;
/** Narrow layout: desktop chrome, stacked (not side-by-side) content. */
export const NARROW_MAX_PX = 900;

function mediaStore(query: string): Readable<boolean> {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return readable(false);
    }
    const mql = window.matchMedia(query);
    return readable(mql.matches, (set) => {
        const onChange = (e: MediaQueryListEvent): void => set(e.matches);
        set(mql.matches);
        mql.addEventListener('change', onChange);
        return () => mql.removeEventListener('change', onChange);
    });
}

export const isPhone = mediaStore(`(max-width: ${PHONE_MAX_PX}px)`);
export const isNarrow = mediaStore(`(max-width: ${NARROW_MAX_PX}px)`);
/** True when any input can hover precisely (mouse / trackpad), i.e. a
 *  keyboard is plausibly attached. Touch-only devices report false. */
export const hasFinePointer = mediaStore('(any-pointer: fine)');
