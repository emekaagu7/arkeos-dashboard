# Landing Design Checklist

Use this checklist when styling any page to match the updated landing baseline.

## Color and Contrast
- Use `--lp-ink` for primary text, `--lp-ink-soft` for body/support text, and `--lp-ink-mute` only for secondary metadata.
- Keep borders on `--lp-line` or `--lp-line-soft`; avoid custom low-alpha grays.
- In dark sections, use `--lp-dark-soft` and `--lp-dark-mute` for readable text hierarchy.
- Keep semantic status colors limited to actual market state (`--lp-green`, `--lp-red`).

## Typography and Spacing
- Reuse landing type classes (`lp-display`, `lp-section-title`, `lp-eyebrow`) instead of one-off inline font sizes.
- Keep eyebrow/meta text at tokenized sizes (`lp-eyebrow`, `lp-eyebrow--compact`) and avoid ad hoc pixel values.
- Follow consistent section rhythm: section header, kicker, content grid, then optional CTA.
- Prefer spacing tokens (`--lp-space-*`) and shared utility classes over inline margins.

## Interaction and Semantics
- Use real `button` elements for in-app actions and scroll/navigation handlers.
- Reserve links (`a`) for true destinations.
- Ensure every interactive element has visible keyboard focus using the shared `:focus-visible` rules.
- Keep hover/active states subtle but clear; avoid introducing new bespoke state colors.

## Layout and Scope Safety
- Keep landing styles scoped to `.lp-root` class patterns to avoid leakage into terminal pages.
- Reuse existing `lp-*` component classes for cards, grids, and section wrappers.
- For mobile behavior, preserve current breakpoints and adjust only through scoped media queries.
- Respect reduced-motion preferences for animation-heavy elements.
