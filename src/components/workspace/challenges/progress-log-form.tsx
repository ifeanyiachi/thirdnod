import { useState, useRef } from 'react'
import { Loader2, Upload, X, ImageIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { logProgress } from '@/lib/workspace-challenges.functions'
import { uploadFeedMedia } from '@/lib/upload.functions'

export function ProgressLogForm({
  slug,
  challengeId,
  challengeType,
  goalMetric,
  approvalRequired,
  onLogged,
}: {
  slug: string
  challengeId: string
  challengeType: string
  goalMetric: string | null
  approvalRequired: boolean
  onLogged: (result: { currentProgress: number; completed: boolean; pendingApproval: boolean }) => void
}) {
  const isHabit = challengeType === 'habit'
  const [progressValue, setProgressValue] = useState(isHabit ? 1 : 1)
  const [note, setNote] = useState('')
  const [evidenceUrl, setEvidenceUrl] = useState<string | undefined>()
  const [evidencePreview, setEvidencePreview] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('slug', slug)
      const result = await uploadFeedMedia({ data: formData })
      setEvidenceUrl(result.publicUrl)
      setEvidencePreview(result.publicUrl)
    } catch {
      setError('Failed to upload evidence')
    } finally {
      setUploading(false)
    }
  }

  function removeEvidence() {
    setEvidenceUrl(undefined)
    setEvidencePreview(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const result = await logProgress({
        data: {
          slug,
          challengeId,
          progressValue: isHabit ? 1 : progressValue,
          note: note.trim() || undefined,
          evidenceUrl,
        },
      })
      setNote('')
      setProgressValue(isHabit ? 1 : 1)
      removeEvidence()
      onLogged(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log progress')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-border bg-muted/30 p-4">
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        Log Progress
      </div>

      {!isHabit && (
        <div>
          <Label htmlFor="progress-value" className="text-xs text-muted-foreground">
            {goalMetric ?? 'Progress'} amount
          </Label>
          <Input
            id="progress-value"
            type="number"
            min={1}
            value={progressValue}
            onChange={(e) => setProgressValue(Number(e.target.value))}
            className="mt-1"
          />
        </div>
      )}

      <div>
        <Label htmlFor="progress-note" className="text-xs text-muted-foreground">
          Note (optional)
        </Label>
        <Input
          id="progress-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What did you do?"
          maxLength={1000}
          className="mt-1"
        />
      </div>

      {evidencePreview ? (
        <div className="relative inline-block">
          <img
            src={evidencePreview}
            alt="Evidence"
            className="max-h-24 rounded-lg border border-border"
          />
          <button
            type="button"
            onClick={removeEvidence}
            className="absolute -right-1.5 -top-1.5 rounded-full bg-foreground p-0.5 text-background shadow-sm"
          >
            <X className="size-3" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          {uploading ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <ImageIcon className="size-3.5" />
          )}
          {uploading ? 'Uploading...' : 'Add evidence'}
        </button>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {approvalRequired && (
        <p className="text-xs text-amber-600">
          Progress will be pending admin approval before counting.
        </p>
      )}

      {error && (
        <p className="text-xs text-red-600">{error}</p>
      )}

      <Button
        type="submit"
        variant="brand"
        size="sm"
        disabled={submitting || uploading || (!isHabit && progressValue < 1)}
        className="w-full"
      >
        {submitting ? (
          <Loader2 className="mr-1.5 size-3.5 animate-spin" />
        ) : (
          <Upload className="mr-1.5 size-3.5" />
        )}
        {isHabit ? 'Check In' : 'Log Progress'}
      </Button>
    </form>
  )
}
