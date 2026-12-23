/*
 * Spot illustrations for the formats cards: a handwritten note, a voice note
 * being recorded, a video being filmed. Calm blue, lilac and sand grounds,
 * with coral kept for small accents.
 */

const SVG = {
  viewBox: '0 0 320 240',
  preserveAspectRatio: 'xMidYMid slice',
  'aria-hidden': true,
  className: 'absolute inset-0 size-full',
} as const

export function TextArt() {
  return (
    <svg {...SVG}>
      <rect width="320" height="240" fill="#edf3fa" />
      <circle cx="270" cy="46" r="62" fill="#cfe0f2" opacity=".6" />
      <rect y="198" width="320" height="42" fill="#dbe6f2" />
      <g transform="rotate(9 238 150)">
        <rect x="186" y="112" width="112" height="74" rx="7" fill="#3d73b8" />
        <path d="M186 119 l56 36 56-36" fill="none" stroke="#2f5f9e" strokeWidth="3.5" strokeLinejoin="round" />
      </g>
      <g transform="rotate(-6 134 128)">
        <rect x="58" y="54" width="156" height="136" rx="9" fill="#fff" />
        <g fill="none" stroke="#4d443c" strokeWidth="3.2" strokeLinecap="round">
          <path d="M78 88 c8-7 16 5 24 0 s16-7 24 0 s16 6 26 0 s14-5 22 0" />
          <path d="M78 112 c8-7 16 5 24 0 s16-7 24 0 s16 6 26 0" />
          <path d="M78 136 c8-7 16 5 24 0 s14-6 20 0" />
          <path d="M150 166 c6-12 14 4 20-4 s8 6 18-2" stroke="#3d73b8" />
        </g>
        <path d="M170 132 c-3-5-11-4-11 2 0 5 11 11 11 11s11-6 11-11c0-6-8-7-11-2z" fill="#c2553a" />
      </g>
      <g transform="rotate(32 222 196)">
        <rect x="164" y="190" width="112" height="13" rx="6.5" fill="#1e1a17" />
        <path d="M276 190 l18 6.5 -18 6.5z" fill="#e9b26a" />
        <rect x="164" y="190" width="20" height="13" rx="5" fill="#3d73b8" />
      </g>
    </svg>
  )
}

export function VoiceArt() {
  const bars = [
    [140, 138, 12], [147, 132, 24], [154, 140, 8], [161, 130, 28], [168, 136, 16], [175, 141, 6],
  ] as const
  return (
    <svg {...SVG}>
      <rect width="320" height="240" fill="#f0ecfe" />
      <rect y="204" width="320" height="36" fill="#d9d1f6" />
      <g fill="none" stroke="#6b5cc7" strokeWidth="7" strokeLinecap="round">
        <path d="M214 84 a52 52 0 0 1 0 72" />
        <path d="M106 84 a52 52 0 0 0 0 72" />
        <path d="M238 64 a82 82 0 0 1 0 112" opacity=".45" />
        <path d="M82 64 a82 82 0 0 0 0 112" opacity=".45" />
      </g>
      <rect x="124" y="36" width="72" height="156" rx="16" fill="#1e1a17" />
      <rect x="130" y="48" width="60" height="132" rx="10" fill="#faf7f4" />
      <circle cx="160" cy="96" r="22" fill="#6b5cc7" />
      <rect x="154" y="82" width="12" height="20" rx="6" fill="#fff" />
      <path d="M149 96 a11 11 0 0 0 22 0 M160 107 v6" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <g fill="#6b5cc7">
        {bars.map(([x, y, h]) => (
          <rect key={x} x={x} y={y} width="4" height={h} rx="2" />
        ))}
      </g>
      <text x="160" y="172" textAnchor="middle" fontSize="11" fontWeight="700" fill="#6f665f">
        0:24
      </text>
    </svg>
  )
}

export function VideoArt() {
  return (
    <svg {...SVG}>
      <rect width="320" height="240" fill="#f7ecd6" />
      <ellipse cx="160" cy="206" rx="120" ry="10" fill="#1e1a17" opacity=".08" />
      <g fill="#e9b26a">
        <path d="M50 50 l4 10 10 4 -10 4 -4 10 -4-10 -10-4 10-4z" />
        <path d="M276 168 l3 7 7 3 -7 3 -3 7 -3-7 -7-3 7-3z" />
      </g>
      <rect x="56" y="52" width="208" height="132" rx="18" fill="#1e1a17" />
      <rect x="66" y="62" width="188" height="112" rx="10" fill="#cfe0f2" />
      <circle cx="210" cy="92" r="20" fill="#f1d3a1" opacity=".8" />
      <path d="M112 174 c6-30 90-30 96 0z" fill="#3d73b8" />
      <circle cx="160" cy="114" r="27" fill="#c98b6b" />
      <path d="M134 106 c4-22 48-22 52 0 c-8-8-44-8-52 0z" fill="#1e1a17" />
      <circle cx="150" cy="114" r="3" fill="#1e1a17" />
      <circle cx="170" cy="114" r="3" fill="#1e1a17" />
      <path d="M150 125 q10 8 20 0" fill="none" stroke="#1e1a17" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="84" cy="78" r="5" fill="#ff6a4a" />
      <text x="94" y="82" fontSize="10" fontWeight="700" fill="#1e1a17">
        REC
      </text>
    </svg>
  )
}
