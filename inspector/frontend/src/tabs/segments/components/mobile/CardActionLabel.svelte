<script lang="ts">
    /**
     * Issue-card action label: the full desktop wording, or icon + one short
     * word on a phone (the full wording stays the button's accessible name via
     * the caller's `aria-label`).
     */
    import { isPhone } from '../../../../lib/stores/viewport';
    import SegIcon, { type SegIconName } from './SegIcon.svelte';

    let { icon, short, full }: { icon: SegIconName; short: string; full: string } = $props();
</script>

{#if $isPhone}<SegIcon name={icon} size={18} /><span>{short}</span>{:else}{full}{/if}
