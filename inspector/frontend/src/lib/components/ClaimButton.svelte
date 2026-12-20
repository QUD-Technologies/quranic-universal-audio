<!--
    Inline claim affordance. Renders only when `task.predicates.can_claim`
    is true, the user is signed in, and the user doesn't already hold a
    different active claim. Clicking opens the global claim-confirm modal
    (one claim path for every entry point); the modal owns the actual
    `claim()` call, the existing-claim warning, and the 409 backstop.
-->
<script context="module" lang="ts">
    import type { CurrentUser } from '../stores/current-user';
    import type { ReciterTask as Task } from '../api/reciter-task';
    import { isSignedIn as signedIn } from '../stores/current-user';

    /** Whether `user` may claim `slug` right now (signed in, claimable, and
     *  not holding another delivery — owners may hold several). */
    export function claimVisible(user: CurrentUser | null, task: Task | null, slug: string): boolean {
        return (
            user !== null &&
            signedIn(user) &&
            task !== null &&
            task.predicates.can_claim &&
            (user.active_claim === null || user.active_claim === slug || user.role === 'owner')
        );
    }
</script>

<script lang="ts">
    import { localeStore, tr } from '$lib/i18n/locale-store';
    import * as m from '$lib/paraglide/messages';

    import type { ReciterTask } from '../api/reciter-task';
    import { SIGN_IN_MESSAGES } from '../sign-in-messages';
    import { openClaimConfirm } from '../stores/claim-confirm-modal';
    import { currentUser, isSignedIn } from '../stores/current-user';
    import { openSignInModal } from '../stores/sign-in-modal';

    export let slug: string;
    export let task: ReciterTask | null;
    /** Optional callback invoked after a successful claim — typically the
     *  parent's "refresh reciter-task immediately" hook. */
    export let onClaimed: (() => void) | null = null;

    $: visible = claimVisible($currentUser, task, slug);

    function _onClick() {
        if (!isSignedIn($currentUser)) {
            openSignInModal(null, SIGN_IN_MESSAGES.claim);
            return;
        }
        openClaimConfirm(slug, { onClaimed });
    }

    $: claimLabel = tr($localeStore, m.common_claim_button_label());
</script>

{#if visible}
    <button type="button" class="seg-btn primary" on:click={_onClick}>
        {claimLabel}
    </button>
{/if}
