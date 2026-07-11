import { useCallback, useEffect, useRef, useState } from 'react'
import { Mic, Square, Play, Pause, Trash2 } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'

const MAX_DURATION = 60

type AudioRecorderProps = {
  audioUrl: string | null
  audioDuration: number | null
  onRecorded: (blob: Blob, durationSecs: number) => void
  onClear: () => void
}

export function AudioRecorder({
  audioUrl,
  audioDuration,
  onRecorded,
  onClear,
}: AudioRecorderProps) {
  const [state, setState] = useState<'idle' | 'recording' | 'recorded'>(() =>
    audioUrl ? 'recorded' : 'idle',
  )
  const [elapsed, setElapsed] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [playbackTime, setPlaybackTime] = useState(0)
  const [permissionDenied, setPermissionDenied] = useState(false)

  const mediaRecorder = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const startTimeRef = useRef(0)
  const localBlobUrl = useRef<string | null>(null)
  const audioEl = useRef<HTMLAudioElement | null>(null)

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      clearTimer()
      if (localBlobUrl.current) URL.revokeObjectURL(localBlobUrl.current)
      if (mediaRecorder.current?.state === 'recording') {
        mediaRecorder.current.stop()
      }
    }
  }, [clearTimer])

  const startRecording = async () => {
    setPermissionDenied(false)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm'

      const recorder = new MediaRecorder(stream, { mimeType })
      mediaRecorder.current = recorder
      chunks.current = []

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.current.push(e.data)
      }

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        clearTimer()

        const blob = new Blob(chunks.current, { type: mimeType })
        const durationSecs = Math.round((Date.now() - startTimeRef.current) / 1000)

        if (localBlobUrl.current) URL.revokeObjectURL(localBlobUrl.current)
        localBlobUrl.current = URL.createObjectURL(blob)

        setState('recorded')
        onRecorded(blob, Math.min(durationSecs, MAX_DURATION))
      }

      recorder.start(250)
      startTimeRef.current = Date.now()
      setState('recording')
      setElapsed(0)

      timerRef.current = setInterval(() => {
        const secs = Math.round((Date.now() - startTimeRef.current) / 1000)
        setElapsed(secs)
        if (secs >= MAX_DURATION) {
          recorder.stop()
        }
      }, 250)
    } catch {
      setPermissionDenied(true)
    }
  }

  const stopRecording = () => {
    if (mediaRecorder.current?.state === 'recording') {
      mediaRecorder.current.stop()
    }
  }

  const togglePlayback = () => {
    const src = localBlobUrl.current ?? audioUrl
    if (!src) return

    if (!audioEl.current) {
      audioEl.current = new Audio(src)
      audioEl.current.onended = () => {
        setPlaying(false)
        setPlaybackTime(0)
      }
      audioEl.current.ontimeupdate = () => {
        setPlaybackTime(Math.floor(audioEl.current!.currentTime))
      }
    }

    if (playing) {
      audioEl.current.pause()
      setPlaying(false)
    } else {
      audioEl.current.src = src
      audioEl.current.play()
      setPlaying(true)
    }
  }

  const handleClear = () => {
    if (audioEl.current) {
      audioEl.current.pause()
      audioEl.current = null
    }
    if (localBlobUrl.current) {
      URL.revokeObjectURL(localBlobUrl.current)
      localBlobUrl.current = null
    }
    setPlaying(false)
    setPlaybackTime(0)
    setElapsed(0)
    setState('idle')
    onClear()
  }

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  const duration = audioDuration ?? elapsed

  return (
    <>
      {state === 'idle' && (
        <div>
          <button
            type="button"
            onClick={startRecording}
            className="flex w-full items-center gap-3 rounded-xl border border-border/50 bg-muted/30 px-4 py-3.5 text-left transition-colors hover:bg-muted/50"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
              <Mic className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Add a voice message</p>
              <p className="text-xs text-muted-foreground">Record a personal audio note (optional)</p>
            </div>
          </button>
          {permissionDenied && (
            <p className="mt-1.5 text-xs text-destructive">Mic access denied</p>
          )}
        </div>
      )}

      {state === 'recording' && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={stopRecording}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-red-500 text-white transition-transform hover:scale-105 active:scale-95"
          >
            <Square className="size-3.5 fill-current" />
          </button>
          <span className="size-2 animate-pulse rounded-full bg-red-500" />
          <span className="text-sm font-medium tabular-nums text-foreground">
            {formatTime(elapsed)}
          </span>
          <div className="h-1 w-24 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-red-500 transition-all"
              style={{ width: `${(elapsed / MAX_DURATION) * 100}%` }}
            />
          </div>
        </div>
      )}

      {state === 'recorded' && (
        <div className="flex items-center gap-2 rounded-full border border-border/60 bg-muted/40 py-1 pl-1 pr-3">
          <button
            type="button"
            onClick={togglePlayback}
            className={cn(
              'flex size-7 shrink-0 items-center justify-center rounded-full transition-colors',
              playing ? 'bg-foreground text-background' : 'bg-brand text-white',
            )}
          >
            {playing ? <Pause className="size-3" /> : <Play className="ml-0.5 size-3" />}
          </button>
          <div className="h-1 w-20 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-brand transition-all"
              style={{
                width: duration > 0 ? `${(playbackTime / duration) * 100}%` : '0%',
              }}
            />
          </div>
          <span className="text-xs tabular-nums text-muted-foreground">
            {formatTime(duration)}
          </span>
          <button
            type="button"
            onClick={handleClear}
            className="flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-destructive"
            title="Remove"
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      )}
    </>
  )
}

export function AudioUploadingIndicator() {
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <Spinner size="sm" />
      <span>Uploading audio...</span>
    </div>
  )
}
