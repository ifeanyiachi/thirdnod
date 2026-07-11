import { cn } from '@/lib/utils'

export function MeditationIllustration() {
  const hairFill = '#3d3d3d'
  const ink = '#8c8c8c'
  const pinkStripe = '#e8a0a0'
  const grayStripe = '#c8c8c8'
  const skin = '#f5dcc8'

  return (
    <svg
      viewBox="0 0 260 245"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-48 w-48"
      aria-hidden="true"
    >
      {/* Hair */}
      <path
        d="M 105 78 Q 116 46 132 49 Q 160 40 192 68 Q 218 88 212 122 Q 206 152 190 160 Q 174 168 160 152 Q 150 142 148 126 Q 140 114 130 110 Q 116 106 108 112 Q 100 112 100 96 Q 100 84 105 78 Z"
        fill={hairFill}
      />

      {/* Head */}
      <circle cx="129" cy="84" r="26" fill={skin} stroke={ink} strokeWidth="1.5" />

      {/* Closed eyes */}
      <path d="M 116 84 Q 121 80 126 84" stroke={ink} strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <path d="M 132 84 Q 137 80 142 84" stroke={ink} strokeWidth="1.5" strokeLinecap="round" fill="none" />

      {/* Serene smile */}
      <path d="M 120 92 Q 129 97 138 92" stroke={ink} strokeWidth="1.5" strokeLinecap="round" fill="none" />

      {/* Torso body */}
      <path
        d="M 96 112 Q 95 175 130 178 Q 165 175 164 112 Q 148 108 130 108 Q 112 108 96 112 Z"
        fill="white"
        stroke={ink}
        strokeWidth="1.5"
      />

      {/* Shirt stripes */}
      <ellipse cx="130" cy="120" rx="29" ry="3.5" fill={grayStripe} />
      <ellipse cx="130" cy="130" rx="30" ry="3.5" fill={pinkStripe} />
      <ellipse cx="130" cy="140" rx="30" ry="3.5" fill={grayStripe} />
      <ellipse cx="130" cy="150" rx="29" ry="3.5" fill={pinkStripe} />
      <ellipse cx="130" cy="160" rx="27" ry="3.5" fill={grayStripe} />
      <ellipse cx="130" cy="170" rx="23" ry="3" fill={pinkStripe} />

      {/* Left arm */}
      <path d="M 97 126 Q 75 116 58 92" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill="none" />

      {/* Left hand */}
      <circle cx="52" cy="86" r="7" stroke={ink} strokeWidth="2" fill="none" />
      <line x1="46" y1="79" x2="44" y2="72" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="52" y1="78" x2="51" y2="71" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="58" y1="79" x2="60" y2="72" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />

      {/* Right arm */}
      <path d="M 163 126 Q 185 116 202 92" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill="none" />

      {/* Right hand */}
      <circle cx="208" cy="86" r="7" stroke={ink} strokeWidth="2" fill="none" />
      <line x1="202" y1="79" x2="200" y2="72" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="208" y1="78" x2="207" y2="71" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="214" y1="79" x2="216" y2="72" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />

      {/* Left leg */}
      <path d="M 97 176 Q 72 200 92 220 Q 110 228 130 222" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill="none" />

      {/* Right leg */}
      <path d="M 163 176 Q 188 200 168 220 Q 150 228 130 222" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill="none" />
    </svg>
  )
}

export function HuggingHeartIllustration({ size = 'lg' }: { size?: 'sm' | 'lg' }) {
  const ink = '#1c1917'
  const skin = '#f5dcc8'
  const heartFill = '#e8614d'

  return (
    <svg
      viewBox="0 0 200 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('mx-auto', size === 'sm' ? 'h-28 w-28' : 'h-40 w-40')}
      aria-hidden="true"
    >
      {/* Joy lines */}
      <path d="M 48 52 Q 42 46 36 50" stroke={ink} strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M 42 38 Q 38 30 32 34" stroke={ink} strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M 152 52 Q 158 46 164 50" stroke={ink} strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M 158 38 Q 162 30 168 34" stroke={ink} strokeWidth="2" strokeLinecap="round" fill="none" />

      {/* Head */}
      <circle cx="100" cy="62" r="28" fill={skin} stroke={ink} strokeWidth="2.5" />

      {/* Hair */}
      <path d="M 78 48 Q 82 28 100 32 Q 118 28 122 48" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill={ink} />
      <path d="M 84 40 Q 88 24 96 30" stroke={ink} strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M 110 30 Q 116 24 118 40" stroke={ink} strokeWidth="2" strokeLinecap="round" fill="none" />

      {/* Closed eyes */}
      <path d="M 86 60 Q 91 55 96 60" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M 104 60 Q 109 55 114 60" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill="none" />

      {/* Warm smile */}
      <path d="M 88 72 Q 100 80 112 72" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill="none" />

      {/* Body */}
      <path
        d="M 64 92 Q 62 160 100 164 Q 138 160 136 92 Q 120 86 100 86 Q 80 86 64 92 Z"
        fill={ink}
        stroke={ink}
        strokeWidth="2"
      />

      {/* Heart */}
      <path
        d="M 100 118 C 100 118 82 104 82 114 C 82 126 100 138 100 138 C 100 138 118 126 118 114 C 118 104 100 118 100 118 Z"
        fill={heartFill}
      />

      {/* Left arm */}
      <path d="M 66 100 Q 42 108 38 130 Q 36 148 56 150 Q 72 150 82 140" stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="82" cy="138" r="6" fill={skin} stroke={ink} strokeWidth="2" />

      {/* Right arm */}
      <path d="M 134 100 Q 158 108 162 130 Q 164 148 144 150 Q 128 150 118 140" stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="118" cy="138" r="6" fill={skin} stroke={ink} strokeWidth="2" />

      {/* Left leg */}
      <path d="M 72 162 Q 56 186 70 200 Q 82 208 100 202" stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none" />

      {/* Right leg */}
      <path d="M 128 162 Q 144 186 130 200 Q 118 208 100 202" stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  )
}
