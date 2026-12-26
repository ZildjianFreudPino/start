# Sightline Design System

Sightline is built on an architectural concert-hall visual language: disciplined spatial alignment, hue-locked obsidian cobalt surfaces, warm stage amber accents, and zero visual noise around the 3D venue viewport.

## Core Tokens (`src/styles/tokens.css`)

- **Hue-Locked Neutrals (Hue 224°)**: Every surface, border, and muted ink derives strictly from `hsl(224, ...)`, preventing warm/cool gray muddiness.
  - Canvas: `hsl(224 32% 5%)`
  - Surface 1–4: `8%`, `11%`, `15%`, `20%` lightness
  - Text Primary / Secondary / Muted: `96%`, `74%`, `58%` lightness
- **Primary Stage Accent (Hue 39°)**: Warm stage amber (`--accent-400: hsl(39 88% 61%)`) reserved strictly for active seats, primary checkout actions, and focus rings.
- **Typography**:
  - Display: `Instrument Serif` (concert titles and venue identity)
  - UI Sans: `Plus Jakarta Sans` (weights 450–700; never thin/light at small sizes)
  - Spatial / Ticket Codes: `JetBrains Mono` with `font-variant-numeric: tabular-nums slashed-zero`

## The 17 Pre-Publish Craftsmanship Standards

1. **Fewer alignment lines**: Shared `--rail-gutter` (24px) aligns header edges, filters, inspector cards, and checkout totals along consistent vertical axes.
2. **Meta tags + preview image**: Full OpenGraph, Twitter Card, JSON-LD `MusicEvent` schema, SVG favicon, and `1200x630` `/og-preview.png`.
3. **24 FPS or more (targeting locked 60 FPS)**: Single-pass `THREE.InstancedMesh` rendering for 1,100+ seats, capped DPR, pre-allocated vectors/matrices, zero per-frame React state churn, and live FPS HUD telemetry.
4. **All shades the same hue**: All neutral surfaces, borders, and shadows use Hue `224°`; all accent surfaces and highlights use Hue `39°`.
5. **Buttons on one line**: Global `button { white-space: nowrap; }` with concise 1–3 word active labels.
6. **Eased gradients**: 6-stop cubic-eased scrim gradients (`--gradient-scrim-top`, `--gradient-scrim-bottom`, `--gradient-pass-sheen`).
7. **Slashed zeros in code**: `.code-num` enforces `font-feature-settings: 'zero' 1, 'tnum' 1` on seat IDs, confirmation codes, and hold timers.
8. **Fade overlaps as a group**: `.fade-group` applies `isolation: isolate` to animated overlays and tooltips.
9. **Highlights stick out**: `.highlight-bleed` applies `-12px` negative horizontal margin with `12px` inner padding so highlighted section rows keep text flush with the primary left rail.
10. **Use the design system**: All colors, shadows, radii, and spacing reference `tokens.css`.
11. **Keep the focus ring**: `:focus-visible` renders a high-contrast double-offset amber ring on every interactive control.
12. **Nothing scrolls sideways**: `overflow-x: clip` and `min-w-0` responsive grids verified across 375px–1440px.
13. **No thin small text**: Small text (`<= 14px`) enforces `font-weight: 500` minimum.
14. **Urgency in words**: Human, truthful inventory copy (e.g., *"14 seats remaining in Orchestra Center"* and *"Seats held for 09:42"*).
15. **Full screens in `svh`**: Viewport layouts use `100svh` with `100vh` fallback.
16. **Tint shadows on color**: Colored buttons and surfaces use hue-matched `hsla(39, ...)` and `hsla(224, ...)` shadows.
17. **Hang the quote marks**: Acoustic reviews use `.hanging-quote` (`hanging-punctuation: first last` + optical negative indent).
