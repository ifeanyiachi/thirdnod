import { useState, useRef, useCallback } from 'react'
import { Play, Pause } from 'lucide-react'
import { cn } from '@/lib/utils'

function formatDuration(secs: number | null) {
  if (!secs) return '0:00'
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function MiniAudioPlayer({
  src,
  duration,
}: {
  src: string
  duration: number | null
}) {
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  const toggle = useCallback(() => {
    if (!audioRef.current) {
      const el = new Audio(src)
      audioRef.current = el
      el.onended = () => {
        setPlaying(false)
        setProgress(0)
      }
      el.ontimeupdate = () => {
        if (el.duration) setProgress((el.currentTime / el.duration) * 100)
      }
    }

    if (playing) {
      audioRef.current.pause()
      setPlaying(false)
    } else {
      audioRef.current.play()
      setPlaying(true)
    }
  }, [src, playing])

  return (
    <div className="mt-1 flex items-center gap-2">
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          toggle()
        }}
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-full transition-colors',
          playing ? 'bg-foreground text-background' : 'bg-brand text-white',
        )}
      >
        {playing ? <Pause className="size-2.5" /> : <Play className="ml-0.5 size-2.5" />}
      </button>
      <div className="h-1 flex-1 rounded bg-muted">
        <div
          className="h-full rounded bg-brand transition-all"
          style={{ width: `${progress}%` }}
        />
      </div>
      <span className="text-[10px] text-muted-foreground">{formatDuration(duration)}</span>
    </div>
  )
}
