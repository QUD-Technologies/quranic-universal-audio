<!-- Compact language dropdown; Auto follows the browser preference. -->
<script lang="ts">
    import * as m from '$lib/paraglide/messages';
    import { i18n, type Locale, type LocaleMode } from '$lib/i18n/locale.svelte';

    // Language names are endonyms, independent of the current UI language.
    const ENDONYMS: Record<Locale, string> = { en: 'English', ar: 'عربي', ckb: 'کوردی' };
    const label = $derived((i18n.locale, m.common_locale_select_label()));
    const autoLabel = $derived((i18n.locale, m.common_locale_auto_option({ language: ENDONYMS[i18n.locale] })));
</script>

<!-- Phones show only a globe; the transparent native select sits on top of
     it, so the platform picker still opens (and at 16px, without iOS zoom). -->
<span class="locale-switch">
<svg class="locale-globe" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.6 2.4 3.6 5.2 3.6 8.5s-1 6.1-3.6 8.5c-2.6-2.4-3.6-5.2-3.6-8.5s1-6.1 3.6-8.5z" />
</svg>
<select
    class="locale-select"
    value={i18n.mode}
    aria-label={label}
    title={label}
    onchange={(event) => i18n.setMode(event.currentTarget.value as LocaleMode)}
>
    <option value="auto">{autoLabel}</option>
    {#each i18n.locales as locale (locale)}
        <option value={locale} lang={locale}>{ENDONYMS[locale]}</option>
    {/each}
</select>
</span>

<style>
    .locale-switch {
        position: relative;
        display: inline-flex;
    }
    .locale-globe {
        display: none;
    }
    @media (max-width: 640px) {
        .locale-switch {
            width: 40px;
            height: 40px;
            align-items: center;
            justify-content: center;
            color: var(--text-secondary);
            background: var(--panel);
            border: 1px solid var(--border-default);
            border-radius: var(--r-2);
        }
        .locale-globe {
            display: block;
            fill: none;
            stroke: currentColor;
            stroke-width: 1.6;
        }
        .locale-switch .locale-select {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            opacity: 0;
        }
    }
    .locale-select {
        height: 32px;
        max-width: 180px;
        min-width: 0;
        padding-inline: 8px;
        border: 1px solid var(--border-default);
        border-radius: var(--r-2);
        background: var(--panel);
        color: var(--text-secondary);
        font: inherit;
        font-size: 0.8125rem;
        cursor: pointer;
        transition: border-color var(--t-fast), color var(--t-fast), background var(--t-fast);
    }
    .locale-select:hover {
        background: var(--panel-2);
        border-color: var(--accent);
        color: var(--accent);
    }
    .locale-select:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
</style>
