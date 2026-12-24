import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"
import { type } from "@/lib/design/tokens"

// Register the type scale so `text-title` counts as a font size, not a colour; otherwise
// cn('text-title', 'text-brand') drops `text-title`.
const twMerge = extendTailwindMerge({
  extend: { theme: { text: Object.keys(type) } },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatRelativeDate(date: Date | string | null): string {
  if (!date) return ''
  const d = typeof date === 'string' ? new Date(date) : date
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  if (diffMins < 1) return 'just now'
  if (diffMins < 60) return `${diffMins}m ago`
  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 30) return `${diffDays}d ago`
  return d.toLocaleDateString()
}

export function formatShortDate(
  date: Date | string | null,
  opts?: { year?: boolean },
): string {
  if (!date) return ''
  const d =
    typeof date === 'string'
      ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00` : date)
      : date
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(opts?.year ? { year: 'numeric' } : {}),
  })
}

export function summarize(summary: string | null, messageBody: string | null, maxLen = 80): string {
  return summary ?? messageBody?.slice(0, maxLen) ?? ''
}

export function escapeLike(s: string): string {
  return s.replace(/[%_\\]/g, (c) => `\\${c}`)
}

export function formatPrice(amount: string | number, currencyCode: string): string {
  const locale = currencyCode === 'NGN' ? 'en-NG' : 'en-US'
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currencyCode,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(amount))
}

/** Delivery estimate, e.g. "1 business day" or "1–2 business days". */
export function formatBusinessDays(min: number, max: number | null): string {
  if (max && max !== min) return `${min}–${max} business days`
  return `${min} business ${min === 1 ? 'day' : 'days'}`
}
