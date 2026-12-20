<script lang="ts">
    /**
     * Stepper — a labelled number with −/+ buttons (44px targets). The phone
     * layout's keyboard-free number entry (ayah from / to, surah).
     */
    import { i18n } from '../../../../lib/i18n/locale.svelte';
    import * as m from '../../../../lib/paraglide/messages';
    import MobileIcon from '../../../../lib/components/mobile/MobileIcon.svelte';

    let { label, value, min, max, format = (n: number) => String(n), onChange }: {
        label: string;
        value: number;
        min: number;
        max: number;
        format?: (n: number) => string;
        onChange: (next: number) => void;
    } = $props();

    const decLabel = $derived((i18n.locale, m.segments_mobile_step_down({ label })));
    const incLabel = $derived((i18n.locale, m.segments_mobile_step_up({ label })));
</script>

<div class="stepper" role="group" aria-label={label}>
    <span class="stepper-label">{label}</span>
    <div class="stepper-row">
        <button type="button" class="stepper-btn" aria-label={decLabel} disabled={value <= min}
            onclick={() => onChange(value - 1)}><MobileIcon name="minus" /></button>
        <output class="stepper-value" aria-live="polite">{format(value)}</output>
        <button type="button" class="stepper-btn" aria-label={incLabel} disabled={value >= max}
            onclick={() => onChange(value + 1)}><MobileIcon name="plus" /></button>
    </div>
</div>

<style>
    .stepper {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
    }
    .stepper-label {
        font-size: var(--fs-meta);
        color: var(--text-muted);
    }
    .stepper-row {
        display: flex;
        align-items: center;
        background: var(--panel);
        border: 1px solid var(--border-default);
        border-radius: var(--r-2);
    }
    .stepper-btn {
        display: grid;
        place-items: center;
        width: 44px;
        height: 44px;
        flex: none;
        color: var(--text-secondary);
        background: transparent;
        border: none;
        cursor: pointer;
    }
    .stepper-btn:disabled {
        color: var(--text-faint);
        cursor: not-allowed;
    }
    .stepper-value {
        flex: 1;
        min-width: 2.5ch;
        text-align: center;
        font-family: var(--font-mono);
        font-size: 1rem;
        color: var(--text-primary);
    }
</style>
