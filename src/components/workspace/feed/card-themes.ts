import { Cake, Trophy, Sparkles, UserPlus, DoorOpen, Heart, PartyPopper, HandHeart } from 'lucide-react'

export type CardTheme = {
  slug: string
  name: string
  background: string
  cardBg: string
  accent: string
  accentMuted: string
  signatureBg: string
  signatureBorder: string
  headerGradient: string
  iconBg: string
  footerBg: string
  fontClass: string
}

export const CARD_THEMES: Record<string, CardTheme> = {
  classic: {
    slug: 'classic',
    name: 'Classic',
    background: 'bg-gradient-to-br from-pink-50 via-rose-50 to-orange-50',
    cardBg: 'bg-white',
    accent: 'text-pink-600',
    accentMuted: 'text-pink-400',
    signatureBg: 'bg-pink-50/60',
    signatureBorder: 'border-pink-100',
    headerGradient: 'from-pink-100/60 to-rose-50/40',
    iconBg: 'bg-pink-100 text-pink-600',
    footerBg: 'bg-pink-50/50',
    fontClass: '',
  },
  confetti: {
    slug: 'confetti',
    name: 'Confetti',
    background: 'bg-gradient-to-br from-yellow-50 via-pink-50 to-purple-50',
    cardBg: 'bg-white',
    accent: 'text-fuchsia-600',
    accentMuted: 'text-fuchsia-400',
    signatureBg: 'bg-gradient-to-br from-yellow-50/50 via-pink-50/50 to-purple-50/50',
    signatureBorder: 'border-fuchsia-100',
    headerGradient: 'from-yellow-100/40 via-pink-100/40 to-purple-100/40',
    iconBg: 'bg-fuchsia-100 text-fuchsia-600',
    footerBg: 'bg-purple-50/40',
    fontClass: '',
  },
  elegant: {
    slug: 'elegant',
    name: 'Elegant',
    background: 'bg-gradient-to-br from-amber-50 via-yellow-50 to-stone-50',
    cardBg: 'bg-white',
    accent: 'text-amber-700',
    accentMuted: 'text-amber-500',
    signatureBg: 'bg-amber-50/50',
    signatureBorder: 'border-amber-200/60',
    headerGradient: 'from-amber-100/50 to-yellow-50/30',
    iconBg: 'bg-amber-100 text-amber-700',
    footerBg: 'bg-stone-50/60',
    fontClass: 'font-heading',
  },
  modern: {
    slug: 'modern',
    name: 'Modern',
    background: 'bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50',
    cardBg: 'bg-white',
    accent: 'text-indigo-600',
    accentMuted: 'text-indigo-400',
    signatureBg: 'bg-indigo-50/50',
    signatureBorder: 'border-indigo-100',
    headerGradient: 'from-blue-100/50 to-indigo-50/30',
    iconBg: 'bg-indigo-100 text-indigo-600',
    footerBg: 'bg-indigo-50/40',
    fontClass: '',
  },
  minimal: {
    slug: 'minimal',
    name: 'Minimal',
    background: 'bg-stone-50',
    cardBg: 'bg-white',
    accent: 'text-stone-700',
    accentMuted: 'text-stone-400',
    signatureBg: 'bg-stone-50/60',
    signatureBorder: 'border-stone-200/60',
    headerGradient: 'from-stone-100/40 to-stone-50/20',
    iconBg: 'bg-stone-100 text-stone-600',
    footerBg: 'bg-stone-50/40',
    fontClass: '',
  },
}

const MILESTONE_TYPE_ICONS: Record<string, typeof Cake> = {
  birthday: Cake,
  work_anniversary: Trophy,
}

export function getThemeForEvent(themeSlug: string | null | undefined): CardTheme {
  return CARD_THEMES[themeSlug ?? 'classic'] ?? CARD_THEMES.classic
}

export function getMilestoneIcon(milestoneType: string): typeof Cake {
  return MILESTONE_TYPE_ICONS[milestoneType] ?? Sparkles
}

const OCCASION_TYPE_ICONS: Record<string, typeof Cake> = {
  welcome: UserPlus,
  farewell: DoorOpen,
  get_well: Heart,
  congratulations: PartyPopper,
  thank_you: HandHeart,
  custom: Sparkles,
}

export function getOccasionIcon(occasionType: string): typeof Cake {
  return OCCASION_TYPE_ICONS[occasionType] ?? Sparkles
}
