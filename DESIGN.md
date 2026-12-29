# Design reference

> **Status (2026-12-11): Phases 1–4 done.** Plus Jakarta Sans everywhere; every text size is a type role; every
> colour class is a token except the decorative content palettes (134, see "Colour"). `design-baseline.json` is 0
> for every other rule, so CI blocks regressions. Remaining optional work: warm-tinted shadows, and moving raw hex in
> email HTML / pinboard `design.ts` / chart palettes onto `tokens.ts` imports.

## Principles

1. **One source per decision.** Every colour, size, line-height, tracking and weight is a named token.
   Components consume tokens, never raw values (`text-[11px]`, `bg-[#a8432b]`, `tracking-[0.12em]`).
2. **Roles, not numbers.** You pick `text-title`, not `text-xl font-semibold leading-snug tracking-tight`.
   A role bundles size + line-height + tracking + default weight, so text lines up everywhere.
3. **Enforced, not documented.** A CI check ratchets down banned patterns; the generated token CSS is
   checked for staleness. A rule that is only written here will drift (Thrivo's doc-only type scale did).
4. **Palette unchanged.** The revamp replaces typography only. Colours keep their current values; they
   just get names.

## Foundations: token pipeline

```
src/lib/design/tokens.ts      ← the only place values are set (colours, type scale, radius, shadow)
        │  scripts/gen-tokens.ts  (runs before dev/build; `pnpm tokens:check` fails CI if stale)
        ▼
src/styles/tokens.gen.css     ← :root CSS variables + @theme mappings. Generated; never edit.
        │  @import from src/styles.css
        ▼
Tailwind utilities             text-title, bg-brand, text-gather-ink, rounded-lg, …
```

`tokens.ts` is also imported directly where CSS can't reach: OG images (`src/routes/api/og/`), email
HTML (`src/lib/email-templates.ts` and friends), the pinboard (`src/components/pinboard/design.ts`) and
chart configs. Those currently hold ~520 raw hex literals.

Two layers:

- **Primitives** (`palette.*`): the raw warm-neutral and coral ramps. Not exposed as utilities, so
  components can't reach for them directly.
- **Semantic** (`color.*`, `text.*`, …): what components use. Each points at a primitive.

## Foundations: typography

### Families

| Token | Stack | Use |
|---|---|---|
| `--font-sans` | `'Plus Jakarta Sans Variable', ui-sans-serif, system-ui, sans-serif` | Everything: body **and** headings |
| `--font-mono` | Tailwind default | Codes, IDs |

Loaded once, self-hosted: `@fontsource-variable/plus-jakarta-sans` (weights 200–800 in one file).
Headings are distinguished by **weight, size and tracking**, not by a second family. (`font-heading` was
removed in Phase 2.) `font-hand` (Caveat) is dropped:
its 8 pinboard/wall uses move to Plus Jakarta Sans title roles. Caveat survives only as a user-pickable
`fonts` row (content, not chrome).

### Weights

Only four: **400** regular (body) · **500** medium (UI labels, buttons, nav) · **600** semibold (small
titles, emphasis) · **700** bold (large titles, display). No `font-light`, `font-extrabold`, `font-black`.

### Type scale

Each role is a Tailwind v4 `--text-*` token with `--line-height`, `--letter-spacing` and `--font-weight`
sub-properties, so a single class sets all four. A weight class (`font-medium`) may still override the
default weight. Tracking is never overridden. Line-height has exactly two sanctioned overrides: `leading-none`
for single-line elements (numerals, badges, icons) and `leading-relaxed` for multi-line prose (messages,
descriptions); `design:check` blocks every other `leading-*`.

The steps deliberately sit on the sizes the app already clusters around (12/13/14/16/18/20/24/30px), so
migrating is mostly a rename, not a visual change.

| Class | Size | Line-height | Tracking | Default weight | Use |
|---|---|---|---|---|---|
| `text-display-lg` | clamp(48px, 7vw, 84px) | 1.05 | -0.03em | 700 | Landing hero only |
| `text-display-hero` | clamp(40px, 5.4vw, 64px) | 1.05 | -0.03em | 700 | Home page hero headline |
| `text-display` | clamp(30px, 21.3px + 2.22vw, 48px) | 1.15 | -0.02em | 600 | Landing section heads, reveal moments |
| `text-headline` | 30px | 1.2 | -0.02em | 700 | Page title (one per page) |
| `text-title-lg` | 24px | 1.25 | -0.015em | 700 | Major section / dialog-hero titles |
| `text-title` | 20px | 1.35 | -0.01em | 600 | Section titles, card titles, dialog titles |
| `text-title-sm` | 18px | 1.4 | -0.005em | 600 | Sub-section titles, list-group headers |
| `text-body-lg` | 16px | 1.6 | 0 | 400 | Lead paragraphs, marketing body, nod message text |
| `text-body` | 14px | 1.5 | 0 | 400 | **Default UI text** (set on `body`) |
| `text-body-sm` | 13px | 1.45 | 0 | 400 | Dense tables, secondary lines, helper text |
| `text-caption` | 12px | 1.4 | 0.005em | 400 | Timestamps, meta, badges, chart axes |
| `text-micro` | 11px | 1.35 | 0.01em | 400 | Tiny counters, pill badges. Floor: nothing smaller |
| `text-eyebrow` | 11px | 1.3 | 0.12em | 600 | Always with `uppercase`: section kickers, column labels |

Rules:

- **11px is the floor.** Today's `text-[9px]`/`text-[10px]` (144 uses) move up to `text-micro`.
- **One `text-headline` per page.** Pages pick from the scale; they don't invent a size.
- **Numbers:** add `tabular-nums` in tables, counters, money and leaderboards.
- **Charts** (recharts `fontSize` props) use `CHART_TEXT` from `src/components/ui/chart-config.ts` (axis ticks and
  legends `micro`, category labels `caption`), which reads `tokens.ts`. No literals.
- **Eyebrows are uniform:** `text-eyebrow uppercase` and a colour, never a weight or tracking class on top.
- **Lead paragraphs** at 18px currently use `text-title-sm font-normal`. That is the one sanctioned weight override
  on a title role; if it spreads, promote it to a `lead` role in `tokens.ts` instead.
- **User-chosen nod fonts** (the `fonts` table) are content, not chrome. They keep their own family but
  always fall back to `var(--font-sans)`, and they still use the scale's sizes.

## Foundations: colour

The Soft Luxe palette is unchanged. Phase 4 named it, folded near-duplicates, and added AA-safe text
shades for the status colours. Values live in `src/lib/design/tokens.ts`; this table is a summary.

### Primitives

| Ramp | Steps |
|---|---|
| `warm` (neutrals) | 0 `#ffffff` · 50 `#faf7f4` · 100 `#f3ede7` · 150 `#f0ebe5` · 200 `#e8e2dc` · 300 `#d8cab9` · 350 `#c4bbb2` · 400 `#9b918a` · 500 `#6f665f` · 550 `#6b5f54` · 600 `#4d443c` · 700 `#3d342c` · 900 `#1e1a17` |
| `coral` | 50 `#fef0ec` · 100 `#fbe8e2` · 200 `#f0d6cc` · 300 `#f2b8a6` · 500 `#c2553a` · 600 `#a8432b` · 800 `#7d2f1d` |

Folded in Phase 4 (2026-12-11): `#4a423c` `#5e544c` → `ink-soft` · `#2a2420` → `foreground` · `#6f655c` → `muted-foreground` ·
`#d6cbc0` `#9c9087` → `inverse-muted` · `#d9cec3` → `paper-edge` · `#e8dfd6` `#efe8e0` `#ede8e2` → `border` ·
`#f8f4ef` → `background` · `#f4efe9` → `secondary` · `#f6e4dd` → `brand-soft` · `#f3dcd3` `#ecd9d1` `#f0d9c9` `#e3b6a7` → `brand-edge` ·
`#4a3f8f` → `contributor-strong` · `#ece7f8` → `contributor-soft`.

### Semantic (utilities)

shadcn names stay (`background`, `foreground`, `card`, `muted`, `muted-foreground`, `border`, `brand`, `accent`,
`destructive`, `sidebar-*`, `chart-*`). Added:

| Group | Utilities | Use |
|---|---|---|
| Brand | `brand-strong` · `brand-soft` · `brand-edge` · `brand-inverse` · `brand-deep` | Hover/pressed and **small brand text** (`brand` itself is 4.2:1 on `background`); tints; tint borders; brand on dark; deep accent |
| Status | `success` · `warning` · `info` · `contributor` · `destructive` | Fills, icons, borders |
| | `…-strong` (e.g. `success-strong`) | **All status text.** Clears 4.5:1 on white, `background` and the `-soft` tint; the base `success`/`warning` do not |
| | `…-soft` | Status backgrounds (pills, alerts, banners) |
| Ink | `ink-soft` | Secondary text on paper/pinboard surfaces |
| Dark sections | `inverse` · `inverse-muted` · `inverse-surface` | Text, meta text and raised cards on `foreground`-coloured sections |
| Paper | `paper` · `paper-edge` · `highlight` | Default nod paper (must match `FALLBACK_PAPER_COLOR`); board/paper edges; sticky-note yellow |
| Decorative | `sand` | Landing "moments" panel |
| Other | `placeholder` · `sidebar-card` · `gather-*` (per occasion, below) | |

Rules:

- **Text in a status colour uses `-strong`.** Light borders/rings use the base at `/30`.
- **Status ≠ decoration.** Card themes (`feed/card-themes.ts`), milestone-card themes, gradients, pinks and
  oranges are content palettes and stay as Tailwind colours (they are the 134 `palette-colour` left in the
  baseline). New status UI must use the tokens; the ratchet blocks new palette colours anywhere.
- `white`/`black` stay allowed for overlays, scrims and text on photos.

## Foundations: radius, shadow, spacing

- **Radius:** unchanged (`--radius: 0.625rem`, `rounded-sm` … `rounded-4xl` derived from it).
- **Shadow (not done, optional):** `shadow-sm` / `shadow-md` / `shadow-lg` / `shadow-xl` could become warm-tinted tokens
  (`rgb(30 26 23 / …)` instead of Tailwind's cool black), so cards sit on the cream background
  naturally. Bare `shadow` (54 uses) maps to `shadow-sm`. `shadow-2xl` is dropped.
- **Spacing:** Tailwind's default 4px scale. Arbitrary spacing (`p-[13px]`) falls under the same ban.

## Components

These apply to every app and public screen. **Workspace is not included yet**: it keeps `ui/button.tsx` as it is.

### Buttons

`Button` / `buttonVariants` from `src/components/ui/app-button.tsx`. Always a pill, always semibold.

| Size | Height | Text | Use |
|---|---|---|---|
| default | 44px | 14px | Every main or secondary action (the composer's "Send nod" is the reference) |
| `sm` | 36px | 14px | Toolbars, dialog footers, rows |
| `lg` | 52px | 16px | Marketing pages and the opened group card (`/n/group/…`) |

| Variant | Use |
|---|---|
| default (black) | Account and navigation: nav call to action, sign in, sign up |
| `brand` (coral) | The one main action on a screen: send, pay, save, create |
| `outline` | Everything beside the main action |
| `ghost` | Quiet text actions next to a real button |
| `destructive` | Delete and remove |

`className` is for layout (`w-full`, `flex-1`, margins). Never override height, radius, padding or text. Links that look
like buttons use `buttonVariants()`. Group screens keep their occasion colour (`gather-accent`).

### Chips

`chipVariants({ tone, selected })` from `src/components/ui/chip.tsx`: 28px, 12px medium text, pill. For filters, suggestions and
single choices, never for actions. Always smaller than a button; on touch screens only the hit area grows. `tone`: `default`,
`gather` (group cards), `inverse` (on a coloured section).

### Fields, labels, cards, page titles

- **Fields:** `<Input size="lg">`; `fieldClass` on native inputs, selects and `SelectTrigger`; `textareaFieldClass` on text areas (all
  from `ui/input.tsx`). 44px, `rounded-lg`, 14px text and placeholder. On touch screens the text is 16px, because iPhones zoom
  in on anything smaller. `className` is for layout and icon padding (`pl-9`).
- **Labels:** `text-body font-medium text-foreground`, above the field.
- **Switches:** `Switch` from `ui/switch.tsx`. **Small tags** ("Sent", "Coming soon"): `<Badge variant="count" shape="pill">` plus a colour.
- **Cards:** `rounded-2xl border border-border bg-card`, no shadow. Shadows are for things that float.
- **Page titles:** `text-title-lg` in the app, `text-headline` for sign-in and guided steps (`text-title-lg` on phones in group card setup), display roles on marketing pages.
  `AppShell` shows `pageTitle` in the top bar from `md` up and above the page on phones; pages don't repeat it.

Applied 2026-12-27 to the app, group cards and public pages. Still hand-made on purpose: icon buttons, list rows, the voice
recorder (shared with workspace), and landing art.

## Enforcement

- `pnpm tokens:check`: fails if `tokens.gen.css` is stale (CI).
- `pnpm design:check`: a script that counts banned patterns in `src/**/*.tsx` and fails if any count
  rises above the committed baseline (`design-baseline.json`). The baseline only goes down. Banned:
  `text-[…]` sizes, `leading-[…]`, `tracking-[…]`, `[#hex]` colours, `[var(--gather|status-…)]`,
  `font-heading` (after migration), `font-light|extrabold|black`, default size classes
  (`text-xs|sm|base|lg|xl|2xl…`), and importing the old `ui/button` outside workspace.
- `cn()` uses `extendTailwindMerge` with the new `text-*` sizes registered, so `cn('text-title', 'text-brand')`
  keeps both classes. **Without this, twMerge silently drops one.**
- The default Tailwind size scale is switched off (`--text-*: initial` in the generated theme), so `text-sm`
  and friends no longer compile; `design:check` still flags them so they fail CI instead of silently doing nothing.
  (This also clears `text-shadow-*`, which nothing uses; add one to `tokens.ts` if needed.)
- `/design` (dev-only route) renders every type role and colour token, so drift is visible.

## Migration

### Old class → new role

| Today | New |
|---|---|
| `text-[9px]`, `text-[10px]`, `text-[11px]` | `text-micro` |
| `text-[10px]`/`[11px]` + `uppercase` + `tracking-wider`/`[0.1–0.14em]` | `text-eyebrow uppercase` |
| `text-xs`, `text-[12px]` | `text-caption` |
| `text-[13px]`, `[12.5px]`, `[13.5px]`, `text-[0.8rem]` | `text-body-sm` |
| `text-sm` | `text-body` (default; usually just delete the class) |
| `text-[15px]`, `text-base` | `text-body-lg` |
| `text-lg`, `text-[17px]`, `text-[19px]` | `text-title-sm` |
| `text-xl` | `text-title` |
| `text-[22px]`, `text-2xl`, `text-[23–26px]` | `text-title-lg` |
| `text-3xl`, `text-[28px]`, `text-[30px]`, `text-[32px]` | `text-headline` |
| `text-4xl`+, `text-[38–44px]`, `clamp(32px,4vw,48px)` | `text-display` |
| `clamp(52px…)`, `clamp(56px…)` | `text-display-lg` |
| `font-heading` + any size | the matching `title`/`headline`/`display` role; drop `font-heading` |

**Watch out:** 43 `font-heading` lines have no weight class. DM Serif Display looked heavy at 400;
Plus Jakarta Sans at 400 will look weak. Those lines must move to a title role (which sets 600/700) **in
the same change** as the font swap, not later.

### Phases

1. **Pipeline, no visual change.** `tokens.ts` + generator + CI check, register `gather-*`/`status-*`/
   `brand-strong` utilities, extend `tailwind-merge`, add `design:check` with today's counts as baseline.
2. **Font swap + type roles.** Install Plus Jakarta Sans, define the scale, migrate every `font-heading`
   and the arbitrary sizes (mostly mechanical with the table above). Unify the 4 copies of the
   user-font loader into `use-load-fonts.ts`. OG images switch from Inter to Plus Jakarta Sans (400/700
   TTF); emails get `'Plus Jakarta Sans', -apple-system, 'Segoe UI', Roboto, sans-serif`.
3. **Hand pass** on the heaviest files: `workspace.$slug/insights.tsx`, `celebrations.tsx`, the landing
   sections, `pinboard/interactions.tsx`, `wall.tsx`, `n/group/$groupId.tsx`. Visual QA: Plus Jakarta
   Sans runs slightly wider than DM Sans, so watch for wrapping in pills, tabs and buttons.
4. **Colour cleanup** (palette utilities → semantic), then turn off the default size scale.

### Decisions (2026-12-11)

1. **Caveat is dropped** from the app chrome (`font-hand` and the `@fontsource/caveat` import go).
2. **Group cover names default to Plus Jakarta Sans** (bold). A different family is used only when the
   user picks one (Montserrat, Caveat, … from the `fonts` table).
3. **Body stays 14px** (`text-body`).

---

## Group cards: occasion palettes (`--gather-*`)

Set per instance by `.gathering-surface[data-occasion="…"]` in `src/styles.css`. The occasion keys are in `src/lib/occasions.ts`.

| Token | Use |
|-------|-----|
| `--gather-surface`, `--gather-surface-2` | Page/card background gradient |
| `--gather-card` | Raised panels, inputs on the surface |
| `--gather-ink`, `--gather-ink-soft` | Text; soft = secondary text (≥ 5.3:1 on the surface) |
| `--gather-accent` | Primary buttons (white text), selected chips, accent text |
| `--gather-seat-dim` | Borders, dividers, avatar fills |
| `--gather-glow` | Decorative glow only, never behind text |

**Contrast rule:** every `--gather-accent` must reach ≥ 4.5:1 against **both** white (button text) and its
`--gather-surface` (accent used as text). In 2026-10 (Phase 7) birthday, farewell, thank-you,
congratulations, just-because and custom were darkened to meet this. Darken by lowering only the OKLCH lightness (keep chroma and hue), and re-check with
`tests/e2e/group-happy-path-phase7.spec.ts`, which runs axe on every group screen.

Use these tokens on group screens instead of `bg-white border-black/5` boxes or green/amber/purple/blue utility pills.

## Group cards: covers (`NodCover`)

One renderer, `src/components/nods/group-cover.tsx`: a 4:5 card led by its headline, used on create, invite,
the signing page, settings and the send preview.

- **Patterns** are `.cover-pattern[data-pattern="…"]`: confetti, sunburst, polka, waves, stripes, petals,
  arches, grid. Each is stored as a `design_assets` row (`metadata.pattern`). Every colour derives from
  `--cover-accent`, and the base stays pale so ink text reads on it. `.cover-pattern-veil` softens the
  pattern behind text.
- **Accent dots** (`COVER_ACCENTS` in `src/lib/group-cover.ts`): `#c2553a` `#c98a2b` `#d0607e`
  `#2f7f86` `#3d6b4f` `#5a4fa0` `#1e1a17`. Small accent-coloured text on a cover is mixed
  `color-mix(in srgb, <accent> 55%, var(--foreground))`, because the amber and pink are too light alone.
- **Headline font:** default Plus Jakarta Sans, bold; or any active `fonts` row, at regular weight. Its size is a
  share of the card's width (`HEADLINE_SIZES`), because the faces run wide or narrow.
- **Photo covers** get a black gradient scrim (25% → 60%), and their text is white.

## Group cards: the envelope (`/n/group/$groupId`)

`src/components/nods/group-envelope*.tsx`: sealed envelope → opened cover → one nod per screen → gift → end.

- **Two views.** The recipient's own link carries a key (`src/lib/recipient-link.ts`); only it shows what the gifts
  are, takes a delivery address and sends the thank-you. Everyone else sees that a gift exists, and ends at the comments.
- **Screen colour** is the nod's own background. `groundColor` picks ink or white text and nudges a mid-tone
  until small text reaches 4.5:1; picture backgrounds get a black/60 scrim. The envelope screen uses the cover accent.
- **"See all N"** shows from two nods up. Above 10 nods, one bar replaces the progress marks and the desktop
  name list shows 8 names around the current one.
- Which nods were read is kept in the browser only (`readNodsKey`).
- **The organizer's draft Preview** is the same component, full screen (`preview`): the recipient's side, with nothing saved.
