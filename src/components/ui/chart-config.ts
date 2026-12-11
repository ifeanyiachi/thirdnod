import { type } from '@/lib/design/tokens'

export const CHART_COLORS = {
  brand: '#c2553a',
  brandLight: 'rgba(194, 85, 58, 0.6)',
  blue: '#3b82f6',
  blueLight: 'rgba(59, 130, 246, 0.6)',
  emerald: '#10b981',
  amber: '#f59e0b',
  purple: '#8b5cf6',
  pink: '#ec4899',
  teal: '#14b8a6',
  indigo: '#6366f1',
  muted: '#a1a1aa',
} as const

export const VALUE_PALETTE = [
  '#c2553a',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#6366f1',
  '#f97316',
  '#06b6d4',
] as const

export const CHART_DEFAULTS = {
  barRadius: [4, 4, 0, 0] as [number, number, number, number],
  horizontalBarRadius: [0, 4, 4, 0] as [number, number, number, number],
  animationDuration: 600,
  tooltipStyle: {
    backgroundColor: 'var(--color-background, #fff)',
    border: '1px solid var(--color-border, #e4e4e7)',
    borderRadius: '8px',
    padding: '8px 12px',
    fontSize: px(type.caption.size),
    color: 'var(--color-foreground, #18181b)',
    boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)',
  },
} as const

/** Chart text on the type scale (recharts takes px). Axis ticks and legends are `micro`, the 11px floor. */
function px(rem: string) {
  return parseFloat(rem) * 16
}

export const CHART_TEXT = {
  /** Value/time axes. */
  axisTick: { fontSize: px(type.micro.size), fill: 'var(--color-muted-foreground)' },
  /** Category axes whose labels are the data (names, departments). */
  categoryTick: { fontSize: px(type.caption.size), fill: 'var(--color-foreground)' },
  legend: { fontSize: px(type.micro.size) },
} as const
