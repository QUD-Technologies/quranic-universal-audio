/**
 * Save a delivery's quality rating (immediately — independent of segment Save
 * and the edit lock) and toast the result. Shared by the desktop select and
 * the phone drop-up.
 */
import { setQualityStatus } from '../../../../lib/api/claims-client';
import * as m from '../../../../lib/paraglide/messages';
import { pushToast } from '../../../../lib/stores/toast';
import type { QualityStatus } from '../../../../lib/types/generated/schemas';
import { qualityLabel } from '../../../../lib/utils/quality-status';

const TOAST_TTL_MS = 2500;

/** True when saved; on failure claims-client has already toasted the error. */
export async function saveQualityStatus(slug: string, next: QualityStatus | null): Promise<boolean> {
    try {
        await setQualityStatus(slug, next);
    } catch {
        return false;
    }
    pushToast({
        kind: 'success',
        text: next ? m.common_quality_saved_toast({ label: qualityLabel(next) }) : m.common_quality_cleared_toast(),
        ttl: TOAST_TTL_MS,
    });
    return true;
}
