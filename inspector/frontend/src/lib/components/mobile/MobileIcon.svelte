<script lang="ts" module>
    /** Stroke icons for the phone layout's icon-only controls (every tab).
     *  24×24 grid, `currentColor`, so every icon follows its button's token colour. */
    export type MobileIconName =
        | 'play' | 'pause' | 'adjust' | 'split' | 'merge-up' | 'merge-down'
        | 'delete' | 'flag' | 'edit' | 'more' | 'check' | 'ignore' | 'context'
        | 'fill' | 'fill-up' | 'fill-down' | 'close' | 'minus' | 'plus' | 'history'
        | 'no-match' | 'auto' | 'goto' | 'timing' | 'merge' | 'mushaf'
        | 'repeat' | 'fullscreen' | 'fullscreen-exit' | 'settings' | 'filter'
        | 'search' | 'bell' | 'info' | 'grid' | 'mail' | 'chevron-down' | 'link'
        | 'claim' | 'unclaim' | 'segments' | 'timestamps';
</script>

<script lang="ts">
    let { name, size = 20 }: { name: MobileIconName; size?: number } = $props();
</script>

<svg class="mobile-icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
    {#if name === 'play'}
        <path class="fill" d="M8 5.5v13l10.5-6.5z" />
    {:else if name === 'pause'}
        <path class="fill" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
    {:else if name === 'adjust'}
        <path d="M7 4v16M17 4v16M3.5 12H7M17 12h3.5M10 9l-3 3 3 3M14 9l3 3-3 3" />
    {:else if name === 'split'}
        <rect x="3" y="7" width="18" height="10" rx="2" /><path d="M12 3v18" stroke-dasharray="2.5 2" />
    {:else if name === 'merge-up'}
        <path d="M4 4h16M12 20V9M7.5 13.5 12 9l4.5 4.5" />
    {:else if name === 'merge'}
        <path d="M4 3.5h16M4 20.5h16M12 6.5v4M9 8.5l3 3 3-3M12 17.5v-4M9 15.5l3-3 3 3" />
    {:else if name === 'merge-down'}
        <path d="M4 20h16M12 4v11M7.5 10.5 12 15l4.5-4.5" />
    {:else if name === 'delete'}
        <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" />
    {:else if name === 'flag'}
        <path d="M5.5 21V3.5" /><path class="flag-cloth" d="M5.5 4.5h12l-2.5 4 2.5 4h-12z" />
    {:else if name === 'edit'}
        <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />
    {:else if name === 'more'}
        <circle class="fill" cx="5.5" cy="12" r="1.7" /><circle class="fill" cx="12" cy="12" r="1.7" /><circle class="fill" cx="18.5" cy="12" r="1.7" />
    {:else if name === 'check'}
        <path d="M4.5 12.5 9.5 17.5 19.5 6.5" />
    {:else if name === 'ignore'}
        <path d="M3 12s3.5-6.5 9-6.5S21 12 21 12s-3.5 6.5-9 6.5S3 12 3 12z" /><circle cx="12" cy="12" r="2.6" /><path d="M4 20 20 4" />
    {:else if name === 'context'}
        <path d="M4 5h16M4 19h16" /><rect x="4" y="9" width="16" height="6" rx="1.5" />
    {:else if name === 'fill'}
        <rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 12h8M12 8v8" />
    {:else if name === 'fill-up'}
        <path d="M5 20h14M12 16V5M7.5 9.5 12 5l4.5 4.5" />
    {:else if name === 'fill-down'}
        <path d="M5 4h14M12 8v11M7.5 14.5 12 19l4.5-4.5" />
    {:else if name === 'close'}
        <path d="M6 6l12 12M18 6 6 18" />
    {:else if name === 'minus'}
        <path d="M6 12h12" />
    {:else if name === 'plus'}
        <path d="M6 12h12M12 6v12" />
    {:else if name === 'history'}
        <path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5M4 4v4.5h4.5M12 8v4.5l3 2" />
    {:else if name === 'no-match'}
        <circle cx="12" cy="12" r="8.5" /><path d="M6 18 18 6" />
    {:else if name === 'goto'}
        <path d="M14 4h6v6M20 4l-8.5 8.5M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    {:else if name === 'timing'}
        <path d="M3 18h18M7 18v-4M12 18V8M17 18v-6M5 5h4M15 5h4" />
    {:else if name === 'auto'}
        <rect x="3" y="7" width="18" height="10" rx="2" /><path d="M12 3v4M12 17v4M9.5 14.5l2.5-5 2.5 5M10.3 13h3.4" />
    {:else if name === 'mushaf'}
        <path d="M12 6.5C10 5 7.5 4.6 4 5v13c3.5-.4 6 0 8 1.5 2-1.5 4.5-1.9 8-1.5V5c-3.5-.4-6 0-8 1.5zM12 6.5v13" />
    {:else if name === 'repeat'}
        <path d="M4.5 10.5V9a3 3 0 0 1 3-3h11M15.5 3l3 3-3 3M19.5 13.5V15a3 3 0 0 1-3 3h-11M8.5 21l-3-3 3-3" />
    {:else if name === 'fullscreen'}
        <path d="M3.5 9V3.5H9M20.5 9V3.5H15M3.5 15v5.5H9M20.5 15v5.5H15" />
    {:else if name === 'fullscreen-exit'}
        <path d="M9 3.5V9H3.5M15 3.5V9h5.5M9 20.5V15H3.5M15 20.5V15h5.5" />
    {:else if name === 'filter'}
        <path d="M4 6.5h16M7 12h10M10 17.5h4" />
    {:else if name === 'settings'}
        <path d="M3 7h10.5M18.5 7H21M3 17h2.5M10.5 17H21" /><circle cx="16" cy="7" r="2.3" /><circle cx="8" cy="17" r="2.3" />
    {:else if name === 'search'}
        <circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 20.5 20.5" />
    {:else if name === 'bell'}
        <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5h4" />
    {:else if name === 'info'}
        <circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5" /><circle class="fill" cx="12" cy="7.8" r="1.1" />
    {:else if name === 'grid'}
        <rect x="4" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2" />
    {:else if name === 'mail'}
        <rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4 7 8 6 8-6" />
    {:else if name === 'chevron-down'}
        <path d="m6 9 6 6 6-6" />
    {:else if name === 'segments'}
        <!-- A stretch of waveform held between segment brackets, a pen in the corner. -->
        <path d="M5 2.5H3v12h2M13 2.5h2v12h-2" /><path d="M6.5 7v3M9 4.8v7.4M11.5 6.5v4" />
        <path d="M12.8 21.2l.8-3 6.4-6.4a1.55 1.55 0 0 1 2.2 2.2l-6.4 6.4zM18.6 13.1l2.2 2.2" />
    {:else if name === 'timestamps'}
        <!-- A thin waveform over two word cells: a phoneme (ðˤ) and a letter (ب). -->
        <path d="M5 4v1.5M8 3v3.5M11 3.6v2.3M14 2.5v4.5M17 3.2v3M20 4v1.5" />
        <rect x="2" y="9.5" width="9.4" height="12" rx="1.8" /><rect x="12.6" y="9.5" width="9.4" height="12" rx="1.8" />
        <text class="fill glyph" x="6.8" y="18.9" text-anchor="middle">ðˤ</text>
        <path d="M14.6 14.2v1.6a1.4 1.4 0 0 0 1.4 1.4h3a1.4 1.4 0 0 0 1.4-1.4v-1.6" /><circle class="fill" cx="17.5" cy="19.4" r="1" />
    {:else if name === 'claim'}
        <circle cx="10" cy="8" r="3.5" /><path d="M3.5 19.5a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6" />
    {:else if name === 'unclaim'}
        <circle cx="10" cy="8" r="3.5" /><path d="M3.5 19.5a6.5 6.5 0 0 1 13 0M16 11h6" />
    {:else if name === 'link'}
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    {/if}
</svg>

<style>
    .mobile-icon {
        display: block;
        flex: none;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.8;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .mobile-icon .glyph {
        font: 600 9px/1 system-ui, sans-serif;
    }
    .mobile-icon .fill {
        fill: currentColor;
        stroke: none;
    }
</style>
