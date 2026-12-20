/** One-word summary of the shuffle's juz' range ("All", "Juz ʿAmma", "3", "4 of 30"). */
import * as m from '../../../lib/paraglide/messages';
import { ALL_JUZ } from '../../../lib/utils/juz';
import type { ShuffleJuzState } from '../stores/shuffle-juz';

export function juzSummary(s: ShuffleJuzState, digits: (n: number) => string): string {
    if (s.preset === 'all' || s.selected.length === 0) return m.ts_footer_juz_value_all();
    if (s.preset === 'amma') return m.ts_footer_juz_value_amma();
    return s.selected.length === 1
        ? digits(s.selected[0]!)
        : m.ts_footer_juz_value_count({ n: digits(s.selected.length), total: digits(ALL_JUZ.length) });
}
