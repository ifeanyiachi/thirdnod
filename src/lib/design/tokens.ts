/**
 * The app's design tokens (DESIGN.md): the only place colours, type, fonts and radius are set.
 * `scripts/gen-tokens.ts` writes them to `tokens.gen.css` (CSS variables + Tailwind `@theme`).
 * `pnpm dev` / `pnpm build` regenerate it, and `pnpm tokens:check` fails CI if it is stale.
 * Code CSS can't reach (OG images, email HTML, canvas, chart configs) imports values from here.
 */

/** Primitives: raw ramps. Not exposed as utilities; semantic tokens point at these. */
export const palette = {
  warm: {
    0: '#ffffff',
    50: '#faf7f4',
    100: '#f3ede7',
    150: '#f0ebe5',
    200: '#e8e2dc',
    300: '#d8cab9',
    350: '#c4bbb2',
    400: '#9b918a',
    500: '#6f665f',
    550: '#6b5f54',
    600: '#4d443c',
    700: '#3d342c',
    900: '#1e1a17',
  },
  coral: {
    50: '#fef0ec',
    100: '#fbe8e2',
    200: '#f0d6cc',
    300: '#f2b8a6',
    500: '#c2553a',
    600: '#a8432b',
    800: '#7d2f1d',
  },
} as const

const { warm, coral } = palette

/**
 * Semantic colours. Each key becomes `--<key>` on :root and a `<utility>-<key>` Tailwind colour
 * (`bg-brand`, `text-success`, …). Values are unchanged from the pre-token `:root` block.
 */
export const color = {
  brand: coral[500],
  'brand-foreground': warm[0],
  'brand-strong': coral[600],
  'brand-soft': coral[100],
  /** Borders on brand tints. */
  'brand-edge': coral[200],
  /** Brand accent on dark surfaces. */
  'brand-inverse': coral[300],
  'brand-deep': coral[800],
  /** Ink a step lighter than foreground: secondary text on paper and pinboard surfaces. */
  'ink-soft': warm[600],
  /** Text on dark surfaces (landing dark sections, footer). */
  inverse: '#f5efe8',
  'inverse-muted': '#bdb2a6',
  /** Pinboard/wall paper edges and board borders. */
  'paper-edge': warm[300],
  /** Default nod paper when no swatch is picked (editor preview and the sent card must match). */
  paper: '#f7f5f2',
  /** Sticky-note yellow (wall). */
  highlight: '#ffe9a8',
  /** Raised card on a dark (foreground-coloured) section. */
  'inverse-surface': '#2a2521',
  /** Decorative panel tint (landing "moments"). */
  sand: '#f7ecd6',
  background: warm[50],
  foreground: warm[900],
  card: warm[0],
  'card-foreground': warm[900],
  popover: warm[0],
  'popover-foreground': warm[900],
  primary: warm[900],
  'primary-foreground': warm[50],
  secondary: warm[100],
  'secondary-foreground': warm[900],
  muted: warm[150],
  /* Darkened from #9b918a (2.9:1, failed WCAG AA) to clear 4.5:1 on white cards,
     --background, the public gradient top (#fef0ec), AND --muted (the pill-tab
     background, the tightest case at 4.74:1). Keeps the warm hue. */
  'muted-foreground': warm[500],
  accent: coral[50],
  // Text on the accent tint: coral-500 is 4.05:1 there, so it uses the AA-safe brand-strong.
  'accent-foreground': coral[600],
  destructive: coral[500],
  /** Destructive/error text: clears 4.5:1 on white, --background and tints, unlike --destructive. */
  'destructive-strong': coral[600],
  'destructive-soft': coral[50],
  border: warm[200],
  input: warm[200],
  ring: coral[500],
  placeholder: warm[350],
  /* Status colours. The base value is for fills, icons and borders; text uses -strong, which clears
     4.5:1 on white, --background and the -soft tint (the base success/warning do not). */
  success: '#2d8a5e',
  'success-strong': '#1f7f54',
  'success-soft': '#ecfdf5',
  warning: '#b58a2e',
  'warning-strong': '#936900',
  'warning-soft': '#fef8ec',
  info: '#3d73b8',
  'info-strong': '#2f5f9e',
  'info-soft': '#edf3fa',
  contributor: '#6b5cc7',
  'contributor-strong': '#4b3f99',
  'contributor-soft': '#f0ecfe',
  'chart-1': warm[200],
  'chart-2': warm[400],
  'chart-3': warm[550],
  'chart-4': warm[700],
  'chart-5': warm[900],
  sidebar: warm[900],
  /* Lightened from #a09488 (3.5:1 on the sidebar share-card panels) to clear 4.5:1 on
     --sidebar and the lightest inner panel (5% white over --sidebar-card). */
  'sidebar-foreground': '#bdb2a6',
  'sidebar-primary': '#f5efe8',
  'sidebar-primary-foreground': warm[900],
  'sidebar-accent': 'rgba(255,255,255,0.08)',
  'sidebar-accent-foreground': '#f5efe8',
  'sidebar-border': 'rgba(255,255,255,0.08)',
  'sidebar-ring': coral[500],
  'sidebar-card': warm[700],
} as const

/**
 * Occasion palette (DESIGN.md, "Group cards"). Values are set per `.gathering-surface[data-occasion]`
 * in styles.css; these names only register them as utilities (`text-gather-ink`, …).
 */
export const gatherColors = [
  'surface',
  'surface-2',
  'card',
  'ink',
  'ink-soft',
  'accent',
  'glow',
  'seat-lit',
  'seat-dim',
] as const

/** One family for body and headings; headings differ by the type role's weight, size and tracking. */
export const font = {
  sans: "'Plus Jakarta Sans Variable', ui-sans-serif, system-ui, sans-serif",
} as const

type TypeRole = {
  size: string
  lineHeight: string
  tracking?: string
  weight?: number
}

/**
 * Type scale (DESIGN.md, "Type scale"): one class sets size, line-height, tracking and weight.
 * Every role sets tracking (0em for body roles): letter-spacing inherits as a computed length, so a
 * body span inside a display heading would otherwise keep the heading's negative tracking.
 */
export const type = {
  'display-lg': { size: 'clamp(3rem, 7vw, 5.25rem)', lineHeight: '1.05', tracking: '-0.03em', weight: 700 },
  'display-hero': { size: 'clamp(2.5rem, 5.4vw, 4rem)', lineHeight: '1.05', tracking: '-0.03em', weight: 700 },
  display: { size: 'clamp(1.875rem, 1.333rem + 2.22vw, 3rem)', lineHeight: '1.15', tracking: '-0.02em', weight: 600 },
  headline: { size: '1.875rem', lineHeight: '1.2', tracking: '-0.02em', weight: 700 },
  'title-lg': { size: '1.5rem', lineHeight: '1.25', tracking: '-0.015em', weight: 700 },
  title: { size: '1.25rem', lineHeight: '1.35', tracking: '-0.01em', weight: 600 },
  'title-sm': { size: '1.125rem', lineHeight: '1.4', tracking: '-0.005em', weight: 600 },
  'body-lg': { size: '1rem', lineHeight: '1.6', tracking: '0em' },
  body: { size: '0.875rem', lineHeight: '1.5', tracking: '0em' },
  'body-sm': { size: '0.8125rem', lineHeight: '1.45', tracking: '0em' },
  caption: { size: '0.75rem', lineHeight: '1.4', tracking: '0.005em' },
  micro: { size: '0.6875rem', lineHeight: '1.35', tracking: '0.01em' },
  eyebrow: { size: '0.6875rem', lineHeight: '1.3', tracking: '0.12em', weight: 600 },
} as const satisfies Record<string, TypeRole>

export const radius = {
  base: '0.625rem',
  scale: { sm: 0.6, md: 0.8, lg: 1, xl: 1.4, '2xl': 1.8, '3xl': 2.2, '4xl': 2.6 },
} as const
