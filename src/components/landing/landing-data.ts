/**
 * Curated content for the marketing landing page. Intentionally static (no DB
 * coupling) so the copy stays on-brand. The live Wall of Gratitude lives at /wall.
 */

/** Hero headlines. The route loader picks one per page load. */
export const HERO_HEADLINES: { lead: string; accent: string }[] = [
  { lead: 'Thought of someone just now?', accent: 'Let them know.' },
  { lead: 'If they crossed your mind,', accent: 'let them know.' },
  { lead: 'Remember what they did for you?', accent: 'Tell them.' },
]

export type HeroNod = {
  id: string
  /** Which kind of nod the tile shows. Defaults to a written one. */
  kind?: 'text' | 'voice' | 'video' | 'photo'
  /** Small bold line above the message ("To Mum", "Voice note · 0:18"). */
  label: string
  message: string
  bg: string
  fg: string
  labelColor: string
}

const INK = '#1e1a17'
const WHITE = '#ffffff'

/** The six tiles that gather into the hero strip, one per kind of nod. */
export const HERO_NODS: HeroNod[] = [
  {
    id: 'mum',
    label: 'To Mum',
    message: 'Thanks for looking out for me. You truly are a friend and a brother.',
    bg: '#fbe8e2',
    fg: INK,
    labelColor: '#a8432b',
  },
  {
    id: 'voice',
    kind: 'voice',
    label: 'Voice note · 0:18',
    message: 'I really enjoyed dinner last night. You were the sweetest. I miss you',
    bg: '#c2553a',
    fg: WHITE,
    labelColor: WHITE,
  },
  {
    id: 'group',
    label: '23 people signed',
    message:
      "Farewell, Mr. Emeka. This place won't be the same. Thank you for the smiles and excitement you brought.",
    bg: '#f0ecfe',
    fg: INK,
    labelColor: '#4b3f99',
  },
  {
    id: 'gift',
    label: 'Gift card · ₦10,000',
    message: 'Saturday was a banger my brooooo. Omo, drinks on me next week. You too much',
    bg: '#1e1a17',
    fg: WHITE,
    labelColor: '#f2b8a6',
  },
  {
    id: 'video',
    kind: 'video',
    label: 'Video · coming soon',
    message: '',
    bg: '#dceee7',
    fg: INK,
    labelColor: INK,
  },
  {
    id: 'kunle',
    kind: 'photo',
    label: 'Photo nod · To Kunle',
    message: 'You are the most beautiful and kind hearted person I know. Keep soaring! Happy birthday!',
    bg: '#dceee7',
    fg: INK,
    labelColor: '#1f6b48',
  },
]
