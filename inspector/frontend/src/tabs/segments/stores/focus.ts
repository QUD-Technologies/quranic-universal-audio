import { writable } from 'svelte/store';

import { LS_KEYS } from '../../../lib/utils/constants';

/** Phone Segments full screen: the app header slides away and the footer
 *  drops its reciter row. Remembered per device. */
function readInitial(): boolean {
    try {
        return localStorage.getItem(LS_KEYS.SEG_FOCUS) === 'true';
    } catch {
        return false;
    }
}

export const segFocus = writable<boolean>(readInitial());

export function toggleSegFocus(): void {
    segFocus.update((on) => {
        const next = !on;
        try {
            localStorage.setItem(LS_KEYS.SEG_FOCUS, String(next));
        } catch {
            /* storage blocked: the toggle still works for this visit */
        }
        return next;
    });
}
