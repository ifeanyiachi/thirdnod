import { useState, useRef, useEffect } from 'react'
import { Play, Pause } from 'lucide-react'
import { cn } from '@/lib/utils'

export function CardAudioPlayer({ audioUrl, duration }: { audioUrl: string; duration: number | null }) {
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [fallback, setFallback] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  const toggle = () => {
    if (!audioRef.current) {
      audioRef.current = new Audio(audioUrl)
      audioRef.current.onended = () => { setPlaying(false); setProgress(0) }
      audioRef.current.ontimeupdate = () => {
        if (audioRef.current) setProgress(audioRef.current.currentTime)
      }
    }
    if (playing) {
      audioRef.current.pause()
      setPlaying(false)
    } else {
      // If this engine can't decode the recorded format (e.g. WebM on some
      // Safari versions), .play() rejects — fall back to native controls.
      audioRef.current.play().then(() => setPlaying(true)).catch(() => setFallback(true))
    }
  }

  useEffect(() => {
    return () => { audioRef.current?.pause() }
  }, [])

  const d = duration ?? 0
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`

  if (fallback) {
    return (
      <audio controls src={audioUrl} aria-label="Voice message" className="mt-3 h-9 w-full max-w-[240px]" />
    )
  }

  return (
    <div className="mt-3 flex items-center gap-2 rounded-full border border-foreground/10 bg-white/60 py-1 pl-1 pr-3">
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-full transition-colors motion-reduce:transition-none',
          playing ? 'bg-foreground text-background' : 'bg-brand text-white',
        )}
      >
        {playing ? <Pause className="size-3" /> : <Play className="ml-0.5 size-3" />}
      </button>
      <div className="h-1 w-16 overflow-hidden rounded-full bg-foreground/10">
        <div
          className="h-full rounded-full bg-brand transition-all motion-reduce:transition-none"
          style={{ width: d > 0 ? `${(progress / d) * 100}%` : '0%' }}
        />
      </div>
      <span className="text-[10px] tabular-nums text-foreground/50">{fmt(d)}</span>
    </div>
  )
}
