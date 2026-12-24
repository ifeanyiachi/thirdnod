/** The "Attach a gift" illustration: a wrapped box with balloons and confetti. */
export function GiftArt() {
  return (
    <svg viewBox="0 0 400 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 size-full">
      <rect width="400" height="320" fill="#f7ecd6" />
      <circle cx="70" cy="70" r="120" fill="#f5d58a" opacity=".55" />
      <rect y="250" width="400" height="70" fill="#e9c99a" />
      <path d="M310 120 v70" stroke="#7d2f1d" strokeWidth="2" />
      <ellipse cx="310" cy="88" rx="28" ry="34" fill="#f2b8a6" />
      <path d="M350 140 v60" stroke="#7d2f1d" strokeWidth="2" />
      <ellipse cx="350" cy="114" rx="22" ry="27" fill="#8fb7a4" />
      <g transform="rotate(-5 140 190)">
        <rect x="70" y="150" width="140" height="104" rx="14" fill="#c2553a" />
        <rect x="60" y="128" width="160" height="34" rx="10" fill="#d9694c" />
        <rect x="130" y="128" width="20" height="126" fill="#f6dcc8" />
        <path d="M140 128 C112 92 82 106 104 128Z" fill="none" stroke="#f6dcc8" strokeWidth="10" strokeLinejoin="round" />
        <path d="M140 128 C168 92 198 106 176 128Z" fill="none" stroke="#f6dcc8" strokeWidth="10" strokeLinejoin="round" />
      </g>
      <rect x="40" y="40" width="10" height="5" rx="2" fill="#c2553a" transform="rotate(30 45 42)" />
      <rect x="230" y="60" width="10" height="5" rx="2" fill="#6b5cc7" transform="rotate(-20 235 62)" />
      <rect x="250" y="160" width="10" height="5" rx="2" fill="#2d8a5e" transform="rotate(50 255 162)" />
      <circle cx="200" cy="40" r="4" fill="#c2553a" />
      <circle cx="260" cy="110" r="4" fill="#e9b26a" />
      <circle cx="36" cy="130" r="4" fill="#6b5cc7" />
    </svg>
  )
}
