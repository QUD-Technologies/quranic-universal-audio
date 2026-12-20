/**
 * Mushaf ⇄ analysis view switch, shared by the desktop Mushaf footer and the
 * phone player's Mushaf button. Leaving or entering the view drops full
 * screen and stops Repeat, which only make sense inside one view.
 */
import { mushafMode } from '../stores/mushaf';
import { mushafFullscreen } from './fullscreen.svelte';
import { mushafRepeat } from './repeat.svelte';

export function toggleMushafView(): void {
    mushafFullscreen.exit();
    mushafMode.update((v) => !v);
    mushafRepeat.stop();
}
