<script lang="ts">
    /** One on/off row in a PhoneSheet (styled by the sheet's row vocabulary). */
    let { label, on, onToggle }: { label: string; on: boolean; onToggle: () => void } = $props();
</script>

<button type="button" class="sheet-row" role="switch" aria-checked={on} onclick={onToggle}>
    <span class="row-label">{label}</span>
    <span class="switch" class:on aria-hidden="true"><span class="knob"></span></span>
</button>
