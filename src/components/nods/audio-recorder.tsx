import { useCallback, useEffect, useRef, useState } from 'react'
import { Mic, Square, Play, Pause, Trash2 } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'

const MAX_DURATION = 60

// Prefer WebM/Opus (Chrome/Firefox/Edge); fall back to MP4/AAC (Safari, which
// does not support WebM capture). Empty string → let the browser pick its
// default, so recording never hard-fails on an unexpected engine.
function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return ''
  }
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
  return candidates.find((t) => MediaRecorder.isTypeSupported(t)) ?? ''
}

type AudioRecorderProps = {
  audioUrl: string | null
  audioDuration: number | null
  onRecorded: (blob: Blob, durationSecs: number) => void
  onClear: () => void
  /** Start recording as soon as it mounts (when there's no recording yet). */
  autoStart?: boolean
}

export function AudioRecorder({
  audioUrl,
  audioDuration,
  onRecorded,
  onClear,
  autoStart = false,
}: AudioRecorderProps) {
  const [state, setState] = useState<'idle' | 'recording' | 'recorded'>(() =>
    audioUrl ? 'recorded' : 'idle',
  )
  const [elapsed, setElapsed] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [playbackTime, setPlaybackTime] = useState(0)
  const [recordError, setRecordError] = useState<string | null>(null)

  const mediaRecorder = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const startTimeRef = useRef(0)
  const localBlobUrl = useRef<string | null>(null)
  const audioEl = useRef<HTMLAudioElement | null>(null)
  const autoStarted = useRef(false)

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
    setRecordError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = pickMimeType()

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)
      mediaRecorder.current = recorder
      chunks.current = []

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.current.push(e.data)
      }

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        clearTimer()

        // Use the recorder's actual type so the blob (and its stored extension)
        // matches what was captured — mp4 on Safari, webm elsewhere.
        const type = recorder.mimeType || mimeType || 'audio/webm'
        const blob = new Blob(chunks.current, { type })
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
    } catch (err) {
      const name = err instanceof DOMException ? err.name : ''
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setRecordError('Mic access denied — enable it in your browser settings.')
      } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
        setRecordError('No microphone found.')
      } else {
        setRecordError("Couldn't start recording on this browser.")
      }
    }
  }

  useEffect(() => {
    // The ref keeps Strict Mode's double effect from opening two recorders.
    if (!autoStart || autoStarted.current || state !== 'idle') return
    autoStarted.current = true
    void startRecording()
  }, [])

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
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand-strong">
              <Mic className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-body font-medium text-foreground">Add a voice message</p>
              <p className="text-caption text-muted-foreground">Record a personal audio note (optional)</p>
            </div>
          </button>
          {recordError && (
            <p className="mt-1.5 text-caption text-destructive" role="alert">{recordError}</p>
          )}
        </div>
      )}

      {state === 'recording' && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={stopRecording}
            aria-label="Stop recording"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-destructive text-white transition-transform hover:scale-105 active:scale-95 motion-reduce:transition-none"
          >
            <Square className="size-3.5 fill-current" />
          </button>
          <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-destructive motion-reduce:animate-none" />
          <span role="timer" aria-label={`Recording, ${formatTime(elapsed)}`} className="text-body font-medium tabular-nums text-foreground">
            {formatTime(elapsed)}
          </span>
          <div className="h-1 w-24 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-destructive transition-all motion-reduce:transition-none"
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
            aria-label={playing ? 'Pause voice message' : 'Play voice message'}
            className={cn(
              'flex size-7 shrink-0 items-center justify-center rounded-full transition-colors motion-reduce:transition-none',
              playing ? 'bg-foreground text-background' : 'bg-brand text-white',
            )}
          >
            {playing ? <Pause className="size-3" /> : <Play className="ml-0.5 size-3" />}
          </button>
          <div className="h-1 w-20 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-brand transition-all motion-reduce:transition-none"
              style={{
                width: duration > 0 ? `${(playbackTime / duration) * 100}%` : '0%',
              }}
            />
          </div>
          <span className="text-caption tabular-nums text-muted-foreground">
            {formatTime(duration)}
          </span>
          <button
            type="button"
            onClick={handleClear}
            className="flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-destructive motion-reduce:transition-none"
            title="Remove"
            aria-label="Remove voice message"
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
    <div className="flex items-center gap-2 text-caption text-muted-foreground">
      <Spinner size="sm" />
      <span>Uploading audio...</span>
    </div>
  )
}
