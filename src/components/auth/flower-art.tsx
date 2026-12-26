/*
 * The vase on the auth pages. A full bunch for sign in and a verified email, one bud for sign up
 * (labelled with the name being typed) and while waiting, a wilted flower for a forgotten password
 * or a dead link. Petals and leaves are the logo mark's teardrop.
 */

type TearProps = { x: number; y: number; length: number; width: number; rotate?: number; className: string }

/** A teardrop with its point at (x, y), growing upwards before rotation. */
function Tear({ x, y, length: l, width: w, rotate = 0, className }: TearProps) {
  const side = w * 0.55
  const shoulder = l * 0.36
  return (
    <path
      d={`M0 0C${-side} ${-shoulder} ${-w} ${-l} 0 ${-l}C${w} ${-l} ${side} ${-shoulder} 0 0Z`}
      transform={`translate(${x} ${y}) rotate(${rotate})`}
      className={className}
    />
  )
}

/** A teardrop with a smaller one inside it, like the logo mark. */
function Petal({ inner, ...tear }: TearProps & { inner: string }) {
  const { x, y, length, width, rotate = 0 } = tear
  return (
    <>
      <Tear {...tear} />
      <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
        <Tear x={0} y={-length * 0.24} length={length * 0.6} width={width * 0.54} className={inner} />
      </g>
    </>
  )
}

type FlowerProps = {
  x: number
  y: number
  size: number
  petals: 5 | 6
  rotate?: number
  petal: string
  inner: string
  centre: string
}

function Flower({ x, y, size, petals, rotate = 0, petal, inner, centre }: FlowerProps) {
  return (
    <>
      {Array.from({ length: petals }, (_, i) => (
        <Petal
          key={i}
          x={x}
          y={y}
          length={size}
          width={size * (petals === 5 ? 0.62 : 0.5)}
          rotate={rotate + (i * 360) / petals}
          className={petal}
          inner={inner}
        />
      ))}
      <circle cx={x} cy={y} r={size * 0.2} className={centre} />
    </>
  )
}

const LEAF = 'fill-success-strong'
const STEM = 'fill-none stroke-success-strong'

function Vase({ y, label }: { y: number; label?: string }) {
  return (
    <>
      <path
        transform={`translate(0 ${y})`}
        d="M212 0H328Q324 46 366 84Q412 134 366 206Q360 214 350 214H190Q180 214 174 206Q128 134 174 84Q216 46 212 0Z"
        className="fill-info"
      />
      <rect x={200} y={y - 10} width={140} height={22} rx={11} className="fill-info-strong" />
      {label && (
        <text
          x={270}
          y={y + 148}
          textAnchor="middle"
          fontSize={label.length > 11 ? 24 : 30}
          fontWeight={700}
          letterSpacing="-0.02em"
          className="fill-white"
        >
          {label}
        </text>
      )}
    </>
  )
}

export function BouquetArt({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 540 600" className={className}>
      <g className={STEM} strokeWidth={9} strokeLinecap="round">
        <path d="M270 120Q274 296 270 406" />
        <path d="M112 196Q180 296 270 406" />
        <path d="M430 184Q360 296 270 406" />
        <path d="M178 318Q220 296 270 406" />
        <path d="M372 312Q320 296 270 406" />
      </g>
      <Tear x={240} y={350} length={96} width={36} rotate={-78} className={LEAF} />
      <Tear x={300} y={350} length={96} width={36} rotate={76} className={LEAF} />
      <Tear x={262} y={300} length={84} width={32} rotate={-28} className={LEAF} />
      <Tear x={280} y={300} length={84} width={32} rotate={30} className={LEAF} />
      <Flower x={112} y={190} size={92} petals={5} rotate={10} petal="fill-white" inner="fill-brand-edge" centre="fill-brand" />
      <Flower x={430} y={180} size={94} petals={6} petal="fill-contributor" inner="fill-white/60" centre="fill-foreground" />
      <Flower x={270} y={112} size={112} petals={5} petal="fill-brand" inner="fill-brand-inverse" centre="fill-foreground" />
      <Flower x={182} y={310} size={58} petals={6} rotate={15} petal="fill-brand-inverse" inner="fill-brand-soft" centre="fill-brand-strong" />
      <Flower x={368} y={306} size={60} petals={5} rotate={-12} petal="fill-white" inner="fill-info/25" centre="fill-info" />
      <Vase y={386} label="For you" />
    </svg>
  )
}

const MAX_NAME = 11

/** Pass `name` (even empty) to label the vase "From …"; leave it out for a plain vase. */
export function BudArt({ name, className }: { name?: string; className?: string }) {
  const first = name?.trim().split(/\s+/)[0] ?? ''
  const short = first.length > MAX_NAME ? `${first.slice(0, MAX_NAME - 1)}…` : first
  return (
    <svg aria-hidden="true" viewBox="0 0 540 432" className={className}>
      <path d="M270 96Q276 128 270 238" className={STEM} strokeWidth={9} strokeLinecap="round" />
      <Tear x={272} y={176} length={86} width={34} rotate={58} className={LEAF} />
      <Tear x={271} y={200} length={72} width={30} rotate={-56} className={LEAF} />
      <Tear x={270} y={112} length={92} width={34} rotate={-24} className="fill-brand-strong" />
      <Tear x={270} y={112} length={92} width={34} rotate={24} className="fill-brand-strong" />
      <Petal x={270} y={114} length={104} width={42} className="fill-brand" inner="fill-brand-inverse" />
      <path d="M244 100Q270 134 296 100Q292 126 270 128Q248 126 244 100Z" className={LEAF} />
      <Vase y={218} label={name === undefined ? undefined : `From ${short || 'you'}`} />
    </svg>
  )
}

export function WiltedArt({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 540 432" className={className}>
      <path d="M270 238C262 150 262 62 318 58C358 56 372 88 372 116" className={STEM} strokeWidth={9} strokeLinecap="round" />
      <Tear x={266} y={184} length={78} width={30} rotate={-122} className={LEAF} />
      <Tear x={266} y={170} length={72} width={28} rotate={112} className={LEAF} />
      <Tear x={372} y={112} length={84} width={32} rotate={156} className="fill-brand-strong" />
      <Tear x={372} y={112} length={84} width={32} rotate={204} className="fill-brand-strong" />
      <Petal x={372} y={110} length={96} width={40} rotate={180} className="fill-brand" inner="fill-brand-inverse" />
      <path d="M346 124Q372 90 398 124Q394 98 372 96Q350 98 346 124Z" className={LEAF} />
      <Petal x={420} y={424} length={60} width={24} rotate={78} className="fill-brand" inner="fill-brand-inverse" />
      <Vase y={218} />
    </svg>
  )
}
