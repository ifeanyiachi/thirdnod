import { Lightbulb } from 'lucide-react'

const WRITING_PROMPTS = [
  "What's your favorite memory together?",
  'What do you admire most about them?',
  'How have they made your life better?',
  'What would you want them to know?',
  'What makes them special to you?',
]

export function WritingPrompts({
  recipientName,
  onSelect,
}: {
  recipientName: string | null
  onSelect: (prompt: string) => void
}) {
  const name = recipientName || 'them'
  const prompts = WRITING_PROMPTS.map((p) => p.replace('them', name))

  return (
    <div className="mt-3">
      <p className="mb-2 flex items-center gap-1.5 text-caption font-medium text-muted-foreground">
        <Lightbulb className="size-3" />
        Need inspiration?
      </p>
      <div className="flex flex-wrap gap-1.5">
        {prompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onSelect(prompt + '\n\n')}
            className="rounded-full border border-border bg-muted/30 px-3 py-1.5 text-micro text-muted-foreground transition-colors hover:border-brand/40 hover:bg-brand/5 hover:text-brand-strong"
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>
  )
}
