/* Small drawings of wishlist items, on a 100×100 canvas. */

export type WishItemArt = 'grinder' | 'book' | 'suitcase' | 'plant'

function Grinder() {
  return (
    <>
      <rect x="39" y="10" width="22" height="7" rx="3" fill="#7d2f1d" />
      <path d="M33 17h34l-6 22H39z" fill="#f5d58a" />
      <circle cx="45" cy="27" r="3" fill="#7d2f1d" />
      <circle cx="53" cy="31" r="3" fill="#7d2f1d" />
      <circle cx="50" cy="23" r="3" fill="#7d2f1d" />
      <rect x="35" y="39" width="30" height="36" rx="6" fill="#c2553a" />
      <rect x="42" y="56" width="16" height="10" rx="2" fill="#a8432b" />
      <rect x="29" y="75" width="42" height="11" rx="4" fill="#1e1a17" />
      <path d="M65 48h13V34" fill="none" stroke="#1e1a17" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="78" cy="31" r="5" fill="#1e1a17" />
    </>
  )
}

function Book() {
  return (
    <g transform="rotate(-8 50 50)">
      <rect x="30" y="16" width="44" height="66" rx="3" fill="#faf7f4" stroke="#e8e2dc" />
      <rect x="26" y="14" width="44" height="66" rx="3" fill="#6b5cc7" />
      <rect x="26" y="14" width="7" height="66" fill="#4b3f99" />
      <rect x="40" y="30" width="22" height="4" rx="2" fill="#f0ecfe" />
      <rect x="40" y="38" width="15" height="4" rx="2" fill="#f0ecfe" />
      <path d="M57 14v24l5-4 5 4V14z" fill="#e9b26a" />
    </g>
  )
}

function Suitcase() {
  return (
    <>
      <rect x="41" y="18" width="18" height="12" rx="4" fill="none" stroke="#1e1a17" strokeWidth="3.5" />
      <rect x="22" y="28" width="56" height="50" rx="8" fill="#2d8a5e" />
      <rect x="34" y="28" width="5" height="50" fill="#1f6b48" />
      <rect x="61" y="28" width="5" height="50" fill="#1f6b48" />
      <circle cx="50" cy="52" r="8" fill="#f5d58a" />
      <path d="M46 52l3 3 6-6" fill="none" stroke="#7d2f1d" strokeWidth="2" />
      <circle cx="32" cy="82" r="4" fill="#1e1a17" />
      <circle cx="68" cy="82" r="4" fill="#1e1a17" />
    </>
  )
}

function Plant() {
  return (
    <>
      <g fill="#5fa07f">
        <ellipse cx="38" cy="40" rx="8" ry="18" transform="rotate(-30 38 40)" />
        <ellipse cx="62" cy="38" rx="8" ry="18" transform="rotate(28 62 38)" />
        <ellipse cx="50" cy="30" rx="8" ry="20" />
      </g>
      <g fill="#2d8a5e">
        <ellipse cx="44" cy="50" rx="6" ry="13" transform="rotate(-50 44 50)" />
        <ellipse cx="57" cy="50" rx="6" ry="13" transform="rotate(50 57 50)" />
      </g>
      <path d="M33 58h34l-5 28H38z" fill="#c2553a" />
      <rect x="31" y="56" width="38" height="8" rx="3" fill="#a8432b" />
    </>
  )
}

const ITEMS: Record<WishItemArt, () => React.ReactNode> = { grinder: Grinder, book: Book, suitcase: Suitcase, plant: Plant }

export function WishItem({ item, bg }: { item: WishItemArt; bg: string }) {
  const Item = ITEMS[item]
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="block size-full">
      <rect width="100" height="100" fill={bg} />
      <Item />
    </svg>
  )
}
