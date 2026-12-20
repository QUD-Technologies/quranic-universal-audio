<script lang="ts">
    /**
     * HeaderPrefs — the phone header's combined language + theme button: one
     * 40px button opening a sheet with both choices. It stands in for the
     * separate LocaleSwitcher / ThemeToggle only when the one-row header has
     * no room for them (`actions/header-fit.ts`).
     */
    import { i18n, type Locale, type LocaleMode } from '../i18n/locale.svelte';
    import * as m from '../paraglide/messages';
    import { themeStore, type ThemeMode } from '../stores/theme.svelte';
    import PhoneSheet from './mobile/PhoneSheet.svelte';

    const ENDONYMS: Record<Locale, string> = { en: 'English', ar: 'عربي', ckb: 'کوردی' };
    const THEMES: readonly ThemeMode[] = ['system', 'light', 'dark'];

    let open = $state(false);

    const t = $derived((i18n.locale, {
        title: m.common_header_prefs_label(),
        language: m.common_locale_select_label(),
        auto: m.common_locale_auto_option({ language: ENDONYMS[i18n.locale] }),
        theme: m.common_theme_label(),
        system: m.common_theme_option_system(),
        light: m.common_theme_option_light(),
        dark: m.common_theme_option_dark(),
    }));
    const languages = $derived<{ mode: LocaleMode; label: string }[]>([
        { mode: 'auto', label: t.auto },
        ...i18n.locales.map((l) => ({ mode: l as LocaleMode, label: ENDONYMS[l] })),
    ]);
</script>

{#snippet choice(label: string, on: boolean, pick: () => void, lang?: string)}
    <button type="button" class="sheet-row" role="radio" aria-checked={on} {lang} onclick={pick}>
        <span class="row-label">{label}</span>
        {#if on}<span class="tick" aria-hidden="true">✓</span>{/if}
    </button>
{/snippet}

<button type="button" class="header-prefs" aria-label={t.title} title={t.title} aria-haspopup="dialog" onclick={() => (open = true)}>
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <circle cx="10.5" cy="10.5" r="7" /><path d="M3.5 10.5h14M10.5 3.5c2.1 2 3 4.3 3 7s-.9 5-3 7c-2.1-2-3-4.3-3-7s.9-5 3-7z" />
        <path class="moon" d="M22 18.2a3.6 3.6 0 1 1-4.2-4.2 2.8 2.8 0 0 0 4.2 4.2z" />
    </svg>
</button>

<PhoneSheet {open} title={t.title} onClose={() => (open = false)}>
    <div class="sheet-section" role="radiogroup" aria-label={t.language}>
        <h3 class="sheet-label">{t.language}</h3>
        {#each languages as l (l.mode)}
            {@render choice(l.label, i18n.mode === l.mode, () => i18n.setMode(l.mode), l.mode === 'auto' ? undefined : l.mode)}
        {/each}
    </div>
    <div class="sheet-section" role="radiogroup" aria-label={t.theme}>
        <h3 class="sheet-label">{t.theme}</h3>
        {#each THEMES as mode (mode)}
            {@render choice(t[mode], themeStore.mode === mode, () => themeStore.setMode(mode))}
        {/each}
    </div>
</PhoneSheet>

<style>
    .header-prefs {
        box-sizing: border-box;
        width: 40px;
        height: 40px;
        display: grid;
        place-items: center;
        padding: 0;
        color: var(--text-secondary);
        background: var(--panel);
        border: 1px solid var(--border-default);
        border-radius: var(--r-2);
        cursor: pointer;
    }
    .header-prefs svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.6;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .header-prefs .moon {
        fill: var(--panel);
    }
    .tick {
        color: var(--accent);
        font-weight: 700;
    }
</style>
