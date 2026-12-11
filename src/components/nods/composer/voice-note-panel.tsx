import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AudioRecorder } from '@/components/nods/audio-recorder'

/**
 * Record a voice note (up to a minute), listen back, then Re-record or
 * Use it. Nothing reaches the nod until "Use it".
 */
export function VoiceNotePanel({
  previewUrl,
  duration,
  recipientFirstName,
  onUse,
  onRemove,
  onClose,
}: {
  /** Playable URL of the voice note already on the nod, if any. */
  previewUrl: string | null
  duration: number | null
  recipientFirstName: string | null
  onUse: (blob: Blob, durationSecs: number) => void
  onRemove: () => void
  onClose: () => void
}) {
  const [pending, setPending] = useState<{ blob: Blob; duration: number } | null>(null)
  // Remounting the recorder resets it, which is how Re-record starts over.
  const [take, setTake] = useState(0)
  const [rerecording, setRerecording] = useState(false)

  const showingSaved = !!previewUrl && !pending && !rerecording

  return (
    <div className="space-y-4">
      <p className="text-body text-muted-foreground">
        Up to a minute. It plays when {recipientFirstName ? `${recipientFirstName} opens` : 'they open'} your nod.
      </p>

      <AudioRecorder
        key={showingSaved ? `saved-${previewUrl}` : `take-${take}`}
        audioUrl={showingSaved ? previewUrl : null}
        audioDuration={showingSaved ? duration : pending?.duration ?? null}
        autoStart={!showingSaved}
        onRecorded={(blob, secs) => setPending({ blob, duration: secs })}
        onClear={() => {
          if (showingSaved) onRemove()
          setPending(null)
        }}
      />

      <div className="flex gap-2">
        {(pending || showingSaved) && (
          <Button
            variant="outline"
            className="h-10 flex-1 rounded-full"
            onClick={() => {
              setPending(null)
              setRerecording(true)
              setTake((t) => t + 1)
            }}
          >
            <RotateCcw className="mr-1.5 size-3.5" />
            Re-record
          </Button>
        )}
        {pending ? (
          <Button
            variant="brand"
            className="h-10 flex-1 rounded-full"
            onClick={() => {
              onUse(pending.blob, pending.duration)
              setPending(null)
              setRerecording(false)
              onClose()
            }}
          >
            Use it
          </Button>
        ) : (
          showingSaved && (
            <Button variant="brand" className="h-10 flex-1 rounded-full" onClick={onClose}>
              Done
            </Button>
          )
        )}
      </div>
    </div>
  )
}
