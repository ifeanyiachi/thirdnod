import { useState } from 'react'
import { cn } from '@/lib/utils'
import { HERO_HEADLINES } from '../landing-data'
import { SendNodForm } from '../send-nod-form'

/*
 * A street at dusk drawn at a fixed 2396px, centred, so phones see the middle
 * block and wide screens see the whole street. x is measured from the centre.
 */
const HEIGHT = 560
const PITCH_X = 72
const PITCH_Y = 88
const WIN = { w: 46, h: 58 }

type Building = { x: number; cols: number; rows: number; fill: string; roof?: 'tank' | 'dish' }

const BUILDINGS: Building[] = [
  { x: -1198, cols: 3, rows: 5, fill: '#1b2c3a' },
  { x: -954, cols: 3, rows: 4, fill: '#7d2f1d', roof: 'tank' },
  { x: -710, cols: 2, rows: 5, fill: '#1b2c3a', roof: 'dish' },
  { x: -538, cols: 3, rows: 4, fill: '#8c3b28', roof: 'tank' },
  { x: -294, cols: 2, rows: 2, fill: '#35506a' },
  { x: -122, cols: 3, rows: 3, fill: '#1b2c3a', roof: 'tank' },
  { x: 122, cols: 3, rows: 2, fill: '#8c3b28', roof: 'dish' },
  { x: 366, cols: 2, rows: 4, fill: '#35506a' },
  { x: 538, cols: 3, rows: 5, fill: '#1b2c3a', roof: 'tank' },
  { x: 782, cols: 2, rows: 4, fill: '#7d2f1d' },
  { x: 954, cols: 3, rows: 5, fill: '#35506a' },
]

type Neighbour = {
  b: number
  col: number
  row: number
  to: string
  message: string
  skin: string
  hair: string
  top: string
  /** Outside the slice of street a phone shows. */
  wideOnly?: boolean
}

const NEIGHBOURS: Neighbour[] = [
  { b: 5, col: 0, row: 1, to: 'Uncle Tunde', message: "You paid my WAEC fees and never mentioned it once. I'm mentioning it.", skin: '#8a5238', hair: '#1e1a17', top: '#6b5cc7' },
  { b: 5, col: 2, row: 1, to: 'Mum', message: 'Thanks for looking out for me, even when I made it hard.', skin: '#a8694a', hair: '#c2553a', top: '#2d8a5e' },
  { b: 3, col: 1, row: 2, to: 'Coach Ray', message: "You drove me to every away game when my dad couldn't. I coach kids now.", skin: '#6e3f2b', hair: '#1e1a17', top: '#c2553a', wideOnly: true },
  { b: 2, col: 1, row: 3, to: 'Mrs. Adeyemi', message: 'You told me my JSS2 essay was the best in the class. I write for a living now.', skin: '#8a5238', hair: '#6b5cc7', top: '#fff', wideOnly: true },
  { b: 7, col: 0, row: 2, to: 'Chidi', message: "You covered my rent the month I lost my job. I'm okay now. I haven't forgotten.", skin: '#7a4630', hair: '#1e1a17', top: '#3d73b8', wideOnly: true },
  { b: 8, col: 1, row: 2, to: 'Kunle', message: 'Keep soaring. Happy birthday!', skin: '#a8694a', hair: '#1e1a17', top: '#b58a2e', wideOnly: true },
]

const roofY = (b: Building) => HEIGHT - 20 - b.rows * PITCH_Y - 26
const windowAt = (b: Building, col: number, row: number) => ({
  x: b.x + 27 + col * PITCH_X,
  y: roofY(b) + 28 + row * PITCH_Y,
})

/** Variation D: every lit window is somebody. Pick one to read the nod they got. */
export function HeroWindows({ headline }: { headline: number }) {
  const [active, setActive] = useState(0)
  const h = HERO_HEADLINES[headline] ?? HERO_HEADLINES[0]

  return (
    <header className="relative overflow-hidden bg-[linear-gradient(#22384a,#4d5f78_52%,#d99a7c_88%)] text-center">
      <div className="relative z-20 mx-auto flex max-w-[760px] flex-col items-center gap-6 px-4 pt-28 sm:pt-36">
        <h1 className="max-w-[12em] text-balance text-display-hero text-white">
          {h.lead} {h.accent}
        </h1>
        <p className="max-w-[40ch] text-pretty text-title-sm font-normal text-inverse">
          Send them a nod: a few words, a voice note, maybe a gift. It’s free, and they open it from a link.
        </p>
        <SendNodForm id="hero-recipient" placeholder="Who came to mind?" className="border-transparent" />
      </div>

      <div className="relative left-1/2 -mt-32 w-[2396px] -translate-x-1/2 text-left" style={{ height: HEIGHT }}>
        <Street />
        {NEIGHBOURS.map((n, i) => {
          const { x, y } = windowAt(BUILDINGS[n.b], n.col, n.row)
          const on = i === active
          return (
            <div
              key={n.to}
              className={cn('absolute', on && 'z-10', n.wideOnly && 'hidden lg:block')}
              style={{ left: 1198 + x, top: y, width: WIN.w, height: WIN.h }}
            >
              <button
                type="button"
                aria-label={`Read the nod to ${n.to}`}
                aria-pressed={on}
                onClick={() => setActive(i)}
                onMouseEnter={() => setActive(i)}
                className={cn(
                  'block size-full overflow-hidden rounded-t-md transition-shadow focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-white',
                  on && 'shadow-[0_0_0_3px_#fff,0_0_44px_10px_rgba(245,200,120,0.65)]',
                )}
              >
                <Person {...n} />
              </button>
              {on && (
                <div className="absolute bottom-[calc(100%+16px)] left-1/2 w-[210px] -translate-x-1/2 rounded-2xl bg-white px-4 py-3 shadow-[0_14px_34px_-12px_rgba(20,15,10,0.6)] sm:w-[270px]">
                  <p className="text-body-sm font-bold text-brand-strong">To {n.to}</p>
                  <p className="mt-0.5 text-body text-foreground">{n.message}</p>
                  <span aria-hidden="true" className="absolute -bottom-1.5 left-1/2 size-3.5 -translate-x-1/2 rotate-45 bg-white" />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </header>
  )
}

function Street() {
  return (
    <svg aria-hidden="true" viewBox={`-1198 0 2396 ${HEIGHT}`} className="absolute inset-0 size-full">
      {BUILDINGS.map((b, bi) => {
        const y = roofY(b)
        const w = b.cols * PITCH_X + 28
        return (
          <g key={b.x}>
            {b.roof === 'tank' && (
              <g fill="#1e1a17">
                <path d={`M${b.x + 34} ${y} v-22 M${b.x + 74} ${y} v-22`} stroke="#1e1a17" strokeWidth="4" />
                <rect x={b.x + 26} y={y - 58} width="56" height="38" rx="6" />
                <rect x={b.x + 44} y={y - 64} width="20" height="8" rx="3" />
              </g>
            )}
            {b.roof === 'dish' && (
              <g stroke="#1e1a17" strokeWidth="4" fill="#1e1a17">
                <path d={`M${b.x + w - 40} ${y} v-20`} />
                <path d={`M${b.x + w - 60} ${y - 40} q4 30 34 30z`} />
              </g>
            )}
            <rect x={b.x} y={y} width={w} height={HEIGHT - y} fill={b.fill} />
            <rect x={b.x - 4} y={y - 4} width={w + 8} height="10" fill="#1e1a17" />
            {Array.from({ length: b.cols * b.rows }, (_, i) => {
              const p = windowAt(b, i % b.cols, Math.floor(i / b.cols))
              const lit = (i * 5 + bi * 3) % 7 === 0
              return (
                <g key={i}>
                  <rect x={p.x} y={p.y} width={WIN.w} height={WIN.h} rx="4" fill={lit ? '#e9b26a' : '#101a24'} opacity={lit ? 0.75 : 0.55} />
                  <path d={`M${p.x + WIN.w / 2} ${p.y} v${WIN.h}`} stroke={b.fill} strokeWidth="3" />
                  <rect x={p.x - 4} y={p.y + WIN.h} width={WIN.w + 8} height="5" fill="#1e1a17" opacity=".5" />
                </g>
              )
            })}
          </g>
        )
      })}
      <rect x="-1198" y={HEIGHT - 20} width="2396" height="20" fill="#1e1a17" />
    </svg>
  )
}

export function Person({ skin, hair, top, bg = '#f8d48c' }: Pick<Neighbour, 'skin' | 'hair' | 'top'> & { bg?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 46 58" className="size-full">
      <rect width="46" height="58" fill={bg} />
      <path d="M4 58 c0-20 38-20 38 0z" fill={top} />
      <rect x="19" y="32" width="8" height="12" rx="4" fill={skin} />
      <circle cx="23" cy="26" r="10.5" fill={skin} />
      <path d="M12 25 c-2-19 24-19 22 0 c-4-7-18-7-22 0z" fill={hair} />
      <circle cx="19" cy="26" r="1.3" fill="#1e1a17" />
      <circle cx="27" cy="26" r="1.3" fill="#1e1a17" />
      <path d="M19 29.5 q4 4 8 0" fill="none" stroke="#1e1a17" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
