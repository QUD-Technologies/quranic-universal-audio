# Multi-viewport (phone · tablet · desktop)

How the frontend serves phones and desktops from **one component tree**, and the rules for adding or changing UI so both stay correct. This is the maintenance contract — read it before touching any visible surface. Per-tab phone details live in their own docs (Segments: [`frontend.md`](frontend.md) → "Phone layout").

## Tiers

| Tier | Width | What it gets |
|---|---|---|
| Phone | ≤ 640px | The phone layout: reflowed, compacted, touch-first. |
| Narrow | 641–900px | Desktop chrome; side-by-side columns stack. |
| Desktop | > 900px | Unchanged desktop layout. |

Touch sizing follows the **pointer**, not the width: `@media (pointer: coarse)` raises targets on any touch device (a tablet at 1024px included).

**Where the tier is read** — `lib/stores/viewport.ts`: `isPhone`, `isNarrow`, `hasFinePointer` (`any-pointer: fine` ⇒ a keyboard/mouse is plausible). The px constants there and every CSS `@media (max-width: 640px | 900px)` move together.

- **CSS first.** Layout differences are media queries in the component's `<style>` or the tab's stylesheet. Same markup, reflowed (`order`, `display: contents`, grid areas).
- **`$isPhone` only when markup genuinely differs** — a control that exists only on one tier (phone icon row, ⋯ sheet, pill strip), or a prop that changes behaviour (`Modal backOnPhone`, `ReciterChip stacked`). Never use it to restyle.
- **`hasFinePointer`** gates keyboard-only affordances (shortcut hints, autofocus that would pop a phone keyboard).

## Rules for every change

1. **Build both tiers in the same PR.** A new control, string or panel is checked at 390px and at desktop width before it ships. No "phone later".
2. **One tree.** No `Mobile*` copy of a desktop component. Phone-only pieces are small leaf components (an icon row, a sheet, a strip) mounted beside the shared markup.
3. **Phone state = desktop state.** A phone control writes the same store a desktop control writes (the pill strip sets `valUiOpenCategory`, exactly what toggling the accordion does). Never fork the logic behind a phone affordance.
4. **No truncation of information the user needs.** Names, references, counts wrap or are deliberately shortened (short form chosen in code, e.g. narrator-only riwayah). No `text-overflow: ellipsis` on them.
5. **Compact, don't cram.** On a phone: drop what is redundant (a time span the waveform already shows), shrink state text to one word or an icon, move rare actions behind one tap (⋯ sheet, chooser). Keep semantic colour.
6. **No wasted rows.** A lone button never gets a row of its own — it joins the nearest row or moves into a sheet.
7. **One row, one height.** Every control sharing a row (icon buttons, pills, inputs, the profile chip, Save beside an identity box) has the **same height and the same top/bottom edges** — on touch that height is 40px. When one control grows for touch, grow its row-mates with it. The one exception is a deliberately larger primary button (the player's round Play), which still shares the row's centre line. Verify by measuring each element's `top` and `height` in the row (they must be equal), never by eye.
8. **Targets ≥ 40–44px** on touch; **inputs ≥ 16px font** on phones (global rule in `styles/base.css` — don't override it down; iOS zooms otherwise).
9. **No horizontal page scroll** at 360px in any locale. Only an inner strip (pills, tables) may scroll sideways, inside its own `overflow-x: auto`.
10. **Gestures:** tap and vertical scroll only; no swipe actions. Drag/pinch only inside a focused editor surface that sets `touch-action: none` (trim/split canvas), the filmstrip (drag snaps to ayahs) — and the one swipe: the Mushaf turns pages by swiping, in place of nav arrows (owner-approved). Avoid the keyboard: steppers, tap/drag selection, custom selectors.
11. **Every string localized** (en/ar/ckb) and checked **RTL**; directional icons mirror under `[dir='rtl']`.
12. **Tokens only** — phone surfaces use the same `var(--token)` colours (see [`theming.md`](theming.md)).
13. **Teach it.** A new or changed touch control updates the phone guide (`guides/editing/MobileGuideContent.svelte`); desktop-only behaviour updates the desktop guides.

## Shared building blocks

| Piece | Where | Use for |
|---|---|---|
| Viewport stores | `lib/stores/viewport.ts` | Tier checks in script/markup. |
| Full-screen modal + back arrow | `lib/components/Modal.svelte` (`backOnPhone`) | Big panels (pickers, history, guides) go full-screen on phones with a leading back arrow. |
| Filter & sort bottom sheet | `lib/components/picker/PickerFilterSheet.svelte` | Every sort/filter/state tab of a list behind one filter button with an active-count badge. |
| Stacked reciter chip | `lib/components/ReciterChip.svelte` (`stacked`, `wrap`) | Arabic over English name, no flag. |
| Phone icon row | `tabs/segments/components/mobile/PhoneRowActions.svelte` | One row of 44px icon actions; `choices` turns one icon into a small menu (Merge ↑/↓). |
| Icon set | `lib/components/mobile/MobileIcon.svelte` | Stroke icons in `currentColor`. |
| 40px icon button | `lib/components/mobile/PhoneIconButton.svelte` | One square icon action (`pressed` = accent on-state); stretches with its row. |
| Reciter identity | `lib/components/mobile/PhoneReciterIdentity.svelte` | Names in full (Arabic over English) + optional riwayah/style corner, `switchable` ⇄. Footer identity cells. |
| Icon + short word label | `tabs/segments/components/mobile/CardActionLabel.svelte` | Full label on desktop, icon + one word on phone. |
| Bottom sheet | `lib/components/mobile/PhoneSheet.svelte` | Scrim + grip + title + close around free content; styles the shared row vocabulary (`.sheet-section`, `.sheet-label`, `.sheet-row`, `.row-value`, `.switch`, `.sheet-btn`, `.sheet-sub`). `SheetSwitch.svelte` is the on/off row. |
| ⋯ sheet (Segments) | `tabs/segments/components/mobile/PhoneMoreSheet.svelte` | Rare actions and preferences behind one tap, on `PhoneSheet`. |
| Stepper | `tabs/segments/components/mobile/Stepper.svelte` | − value + input without a keyboard. |
| Category pill strip | `tabs/segments/components/validation/PhoneCategoryPills.svelte` | Sticky, horizontally scrolling tab-like pills. |
| Diff separator | `tabs/segments/components/history/HistorySeparator.svelte` | "N → M" dashed rule instead of arrow geometry. |
| Touch canvas gestures | `tabs/segments/utils/edit/canvas-gestures.ts`, `utils/waveform/touch-grip.ts` | Pointer capture, widened hit radius, pinch zoom, finger grips. |
| Custom select | `lib/components/mobile/PhoneSelect.svelte` | Replaces a native `<select>` on phones: a field-shaped button opens a centred card of 44px options. Never put it inside a `<label>` (a tap on the card would re-open it); `onChange` fires after the card closes, so a caller's smooth scroll isn't cancelled by the focus hand-back. |
| Filter page body | `lib/components/picker/PickerFacetStack.svelte`, `SortRadios.svelte` | Chips per facet + sort as radio rows, inside a full-screen filter page. |
| Admin list filters | `tabs/dashboard/components/admin/AdminPhoneFilters.svelte` | Search field + filter icon (active-facet badge) → full-screen chip page; single- (`active`) or multi-select (`isActive`) facets, optional sort. |
| Toasts | `lib/components/ToastHost.svelte` | On phones: full-width at the top, clear of the bottom player and the keyboard. |

When a second tab needs a piece that lives under `tabs/segments/`, **promote it to `lib/components/mobile/`** in that PR (`lib/` is the cross-tab home) instead of importing across tabs.

## Recurring patterns

- **App chrome (phone):** one header row — QUD³ mark · tabs · language · theme · profile (the pill itself signs out). `lib/actions/header-fit.ts` tries five steps against the real row and keeps the first with no overflow: active tab named with separate language/theme buttons; named with the combined `HeaderPrefs` button (one sheet for both); three tab icons with separate buttons; the same with the profile as its avatar alone; and, last, that with the combined button. The Hugging Face Space pill (`lib/utils/space-header.ts`) and the profile's role badge are hidden; the project links live in a Dashboard-only strip pinned under the player (`ExternalLinks variant="strip"`), whose height lifts the player stack through `--shell-links-h` (0 elsewhere). Anything new fixed to the bottom adds that var to its offset.

- **Lists:** cards stacked meta → content → one icon row. Focused/selected state reveals extra actions (Flag) instead of showing them on every card.
- **Shell player (Dashboard + Timestamps):** `BottomPlayer` on phones is one row — ▶ · identity (`phone-identity` slot) · surah (as wide as the widest surah name in this locale) · tab actions (`phone-actions`) · speed · `phone-more`, every control 40px. The reciter is never shortened: `lib/stores/player-fit.ts::decideFit` gives up, in order, the riwayah/style corner, speed (into ⋯), then the second-language name. The progress rail shows only when there is no filmstrip. Both tabs fill `phone-more` with a ⋯ sheet (`TimestampsPhoneMore` / `DashboardPhoneMore`; the reading-line rows are the shared `ReadingLineSettings`). The player publishes its measured height (`offsetHeight`, border included) as `--player-h` on phones (the static token stays the desktop value), so NowReciting and tab paddings stack on the real height.
- **Footers:** at most two rows — identity/state + primary action, then transport. A row that may run out of room degrades in steps measured from its cells' natural widths (text → icons → into ⋯), never from its own output. Everything else goes in the ⋯ sheet. A mode that takes over (save preview) fills the whole row with equal-width buttons.
- **Pickers / search pages:** two chrome rows max — back-arrow title, then search + filter icon. Options with zero results are hidden, not dimmed.
- **Categories / tabs inside a view:** a pill strip that sets the same store the desktop control sets; tapping the active pill returns to the base view.
- **Short choices:** centred custom selectors (surah, ayah); a small enum cycles on tap (speed).
- **Detail pages:** a desktop table becomes cards — one card per row, every field kept (wrapping, never truncated); tapping the card's text expands its history as a vertical timeline; its actions share one 40px row.
- **Forms:** full-screen with a back arrow; custom selects (`PhoneSelect`) instead of native pickers; 44px fields at 16px text; long intros collapse into a `<details>`. Flows a phone can't do well say so in place (the submit wizard takes only an existing reciter + playlist).
- **Admin (phone):** only Users, Requests, Reviews and Releases (Users as `UsersPhoneList` cards, role + sort behind the filter page, the user detail full screen); tabs sit in the body under the back-arrow title; each list is search + filter page + wrapping cards. Admin chrome stays English and its RTL mirroring is deferred (see `i18n.md`).
- **Onboarding:** phone-only guides (`PHONE_GUIDE_KEYS` in `guides/registry.ts`) gate the first phone edit even when every desktop guide is read.

## Verifying a change

- Drive the real app with touch emulation (Playwright `isMobile` + `hasTouch`) at **390×844** and **360×780**, plus one desktop width. Real taps/drags via CDP, not synthetic clicks, for anything gesture-driven.
- Assert `document.documentElement.scrollWidth === innerWidth` and `visualViewport.scale === 1`; list interactive elements under 40px; for every row of controls, assert equal `top` and `height` across its members.
- Check en + one RTL locale; light + dark only when colours changed.
- The dev bucket is shared: block non-GET `/api` calls in the harness when exercising edits.
- Assert data after edits (row counts, refs, the save preview / history), not just screenshots.
