<script lang="ts" context="module">
    // Open modals that hold the body scroll lock. Counted, so a nested modal
    // closing (a PhoneSelect card over a page) — or one swapped for another
    // when the viewport crosses a breakpoint — never unlocks the page while
    // another modal is still open.
    let scrollLocks = 0;
</script>

<script lang="ts">
    /**
     * Modal — accessible modal shell with focus trap, Esc close,
     * backdrop click close, and body scroll lock for the lifetime of
     * the open state.
     *
     * Consumers supply the body via the default slot and optionally a
     * footer via the named slot. The header is rendered iff `title` is
     * set; consumers wanting a custom header should pass an empty title
     * and use the `header` slot.
     */
    import { createEventDispatcher, onDestroy, tick } from 'svelte';

    import { localeStore, tr } from '$lib/i18n/locale-store';
    import * as m from '$lib/paraglide/messages';

    import { portal } from '../actions/portal';
    import Icon from '../icons/Icon.svelte';
    import { isPhone } from '../stores/viewport';

    export let open = false;
    export let title: string | null = null;
    /** Accessible label for the close button. Defaults to the localized "Close". */
    export let closeLabel: string | null = null;

    $: effectiveCloseLabel = closeLabel ?? tr($localeStore, m.common_action_close());
    /** ``'wide'`` gives a near-fullscreen shell (admin dashboard);
     * ``'narrow'`` hugs its content (reading-width info / prose modals).
     * Default leaves every existing caller unchanged. */
    export let size: 'default' | 'wide' | 'narrow' = 'default';
    /** Raise the modal above other stacked overlays (e.g. opened on top of the
     * segments guides gate). Default keeps the normal layer. */
    export let elevated = false;
    /** On phones the modal is a full page: show a leading back arrow instead
     * of the trailing ×. */
    export let backOnPhone = false;
    $: showBack = backOnPhone && $isPhone;

    const dispatch = createEventDispatcher<{ close: void }>();

    let modalEl: HTMLDivElement | null = null;
    let previouslyFocused: HTMLElement | null = null;
    let scrollLocked = false;

    $: void manageOpen(open);

    async function manageOpen(o: boolean): Promise<void> {
        if (o) {
            previouslyFocused = document.activeElement as HTMLElement | null;
            lockScroll();
            await tick();
            focusFirst();
        } else {
            unlockScroll();
            previouslyFocused?.focus?.();
            previouslyFocused = null;
        }
    }

    function lockScroll(): void {
        if (scrollLocked) return;
        scrollLocked = true;
        scrollLocks++;
        document.body.style.overflow = 'hidden';
    }

    function unlockScroll(): void {
        if (!scrollLocked) return;
        scrollLocked = false;
        scrollLocks = Math.max(0, scrollLocks - 1);
        if (scrollLocks === 0) document.body.style.overflow = '';
    }

    function focusFirst(): void {
        if (!modalEl) return;
        const focusable = getFocusable();
        const first = focusable[0];
        if (first) first.focus();
        else modalEl.focus();
    }

    function getFocusable(): HTMLElement[] {
        if (!modalEl) return [];
        return Array.from(
            modalEl.querySelectorAll<HTMLElement>(
                'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
            ),
        );
    }

    function onKey(e: KeyboardEvent): void {
        if (e.key === 'Escape') {
            e.preventDefault();
            dispatch('close');
            return;
        }
        if (e.key !== 'Tab') return;
        const focusable = getFocusable();
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) {
            e.preventDefault();
            return;
        }
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey && active === first) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && active === last) {
            e.preventDefault();
            first.focus();
        }
    }

    function onBackdropClick(e: MouseEvent): void {
        if (e.target === e.currentTarget) dispatch('close');
    }

    onDestroy(() => unlockScroll());
</script>

{#if open}
    <div
        class="backdrop"
        class:elevated
        use:portal
        on:click={onBackdropClick}
        on:keydown={onKey}
        role="presentation"
    >
        <div
            class="modal"
            class:wide={size === 'wide'}
            class:narrow={size === 'narrow'}
            bind:this={modalEl}
            role="dialog"
            aria-modal="true"
            aria-label={title ?? effectiveCloseLabel}
            tabindex="-1"
        >
            {#if title || $$slots.header}
                <header class="modal-header" class:with-back={showBack}>
                    {#if showBack}
                        <button
                            type="button"
                            class="modal-back"
                            aria-label={effectiveCloseLabel}
                            on:click={() => dispatch('close')}
                        ><Icon name="arrow-left" size={20} /></button>
                    {/if}
                    {#if $$slots.header}
                        <slot name="header" />
                    {:else}
                        <h2 class="modal-title">{title}</h2>
                    {/if}
                    {#if !showBack}
                        <button
                            type="button"
                            class="modal-close"
                            aria-label={effectiveCloseLabel}
                            on:click={() => dispatch('close')}
                        >×</button>
                    {/if}
                </header>
            {/if}

            <div class="modal-body">
                <slot />
            </div>

            {#if $$slots.footer}
                <footer class="modal-footer">
                    <slot name="footer" />
                </footer>
            {/if}
        </div>
    </div>
{/if}

<style>
    .backdrop {
        position: fixed;
        inset: 0;
        background: var(--scrim);
        backdrop-filter: blur(3px);
        z-index: 120;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: var(--s-6);
        animation: backdrop-in var(--t-slow) var(--ease-out-quart);
    }
    /* Stack above the segments guides gate (z 950) / accordion guide (z 1000)
     * when an info modal is opened on top of them. */
    .backdrop.elevated { z-index: 1050; }
    @keyframes backdrop-in { from { opacity: 0; } to { opacity: 1; } }

    .modal {
        width: min(1080px, 92vw);
        height: min(720px, 86vh);
        background: var(--canvas);
        border: 1px solid var(--border-default);
        border-radius: var(--r-3);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        box-shadow: var(--shadow-modal);
        animation: modal-in var(--t-slow) var(--ease-out-expo);
    }
    .modal.wide {
        width: min(1480px, 95vw);
        height: min(900px, 92vh);
    }
    .modal.narrow {
        width: min(640px, 94vw);
        height: auto;
        max-height: 86vh;
    }
    @keyframes modal-in {
        from { opacity: 0; transform: translateY(12px) scale(0.985); }
        to   { opacity: 1; transform: none; }
    }

    .modal-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: var(--s-4) var(--s-6);
        border-bottom: 1px solid var(--border-quiet);
        flex-shrink: 0;
    }
    .modal-title {
        font-size: var(--fs-h3);
        font-weight: 500;
        color: var(--text-primary);
        letter-spacing: 0.005em;
        margin: 0;
    }
    .modal-close {
        width: 32px;
        height: 32px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--text-muted);
        background: transparent;
        border: none;
        border-radius: var(--r-2);
        font-size: 18px;
        cursor: pointer;
        transition: color var(--t-fast), background var(--t-fast);
    }
    .modal-close:hover {
        color: var(--text-primary);
        background: var(--panel);
    }

    .modal-body {
        flex: 1;
        min-height: 0;
        overflow: auto;
    }

    .modal-footer {
        padding: var(--s-3) var(--s-6);
        border-top: 1px solid var(--border-quiet);
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-shrink: 0;
        font-size: var(--fs-meta);
        color: var(--text-muted);
    }

    /* Phone: default / wide modals become full-screen sheets with a 44px
     * close target; `narrow` stays a centered card (pickers, short forms). */
    @media (max-width: 640px) {
        .backdrop {
            padding: 0;
        }
        .modal,
        .modal.wide {
            width: 100vw;
            height: 100dvh;
            border: none;
            border-radius: 0;
        }
        .modal.narrow {
            width: calc(100vw - 24px);
            max-height: 92dvh;
        }
        .modal-header {
            padding: var(--s-2) var(--s-2) var(--s-2) var(--s-4);
        }
        .modal-close {
            width: 44px;
            height: 44px;
            font-size: 22px;
        }
        .modal-header.with-back {
            justify-content: flex-start;
            gap: var(--s-1);
            padding-inline-start: var(--s-1);
        }
        .modal-back {
            display: grid;
            place-items: center;
            width: 44px;
            height: 44px;
            flex: none;
            padding: 0;
            color: var(--text-secondary);
            background: transparent;
            border: none;
            border-radius: var(--r-2);
            cursor: pointer;
        }
        :global([dir='rtl']) .modal-back :global(svg) {
            transform: scaleX(-1);
        }
        .modal-footer {
            padding: var(--s-2) var(--s-3) calc(var(--s-2) + env(safe-area-inset-bottom, 0px));
        }
    }
</style>
