import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Crown, Trophy, Calendar } from 'lucide-react'
import {
  getHallOfFame,
  getAwardPrograms,
} from '@/lib/workspace-awards.functions'
import { PageHeader } from '@/components/workspace/page-header'
import { EmptyState } from '@/components/workspace/empty-state'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/awards/hall-of-fame',
)({
  loader: async ({ params }) => {
    const [winners, programs] = await Promise.all([
      getHallOfFame({ data: { slug: params.slug, limit: 50, offset: 0 } }),
      getAwardPrograms({ data: { slug: params.slug } }),
    ])
    return { winners, programs }
  },
  component: HallOfFamePage,
})

type Winner = Awaited<ReturnType<typeof getHallOfFame>>[number]

function HallOfFamePage() {
  const { winners, programs } = Route.useLoaderData()
  const [programFilter, setProgramFilter] = useState<string>('all')

  const uniquePrograms = Array.from(
    new Map(programs.map((p) => [p.name, { name: p.name, imageUrl: p.imageUrl }])).values(),
  )

  const filtered = programFilter === 'all'
    ? winners
    : winners.filter((w) => w.programName === programFilter)

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 sm:px-8 py-8">
        <PageHeader
          title="Hall of Fame"
          subtitle="Celebrating past award winners"
          count={filtered.length}
          className="mb-8"
        />

        {uniquePrograms.length > 1 && (
          <div className="mb-6 flex flex-wrap gap-2">
            <button
              onClick={() => setProgramFilter('all')}
              className={`rounded-lg border px-3 py-1.5 text-caption font-medium transition-colors ${
                programFilter === 'all'
                  ? 'border-brand bg-brand/5 text-brand-strong'
                  : 'border-border text-muted-foreground hover:border-foreground/30'
              }`}
            >
              All Programs
            </button>
            {uniquePrograms.map((p) => (
              <button
                key={p.name}
                onClick={() => setProgramFilter(p.name ?? 'all')}
                className={`rounded-lg border px-3 py-1.5 text-caption font-medium transition-colors ${
                  programFilter === p.name
                    ? 'border-brand bg-brand/5 text-brand-strong'
                    : 'border-border text-muted-foreground hover:border-foreground/30'
                }`}
              >
                {p.imageUrl && <img src={p.imageUrl} alt="" className="mr-1 inline-block size-4 rounded object-cover" />}
                {p.name}
              </button>
            ))}
          </div>
        )}

        {filtered.length === 0 ? (
          <EmptyState
            icon={Trophy}
            title="No winners yet"
            description="Winners will appear here once award cycles are completed and announced."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {filtered.map((winner, i) => (
              <WinnerCard key={`${winner.winnerName}-${winner.cycleNumber}-${i}`} winner={winner} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function WinnerCard({ winner }: { winner: Winner }) {
  return (
    <div className="rounded-xl border border-warning/30 bg-gradient-to-br from-amber-50/50 to-orange-50/30 p-5">
      <div className="flex items-start gap-3">
        {winner.programImageUrl ? (
          <img src={winner.programImageUrl} alt={winner.programName} className="size-10 rounded-lg object-cover" />
        ) : (
          <span className="flex size-10 items-center justify-center rounded-lg bg-warning-soft">
            <Trophy className="size-5 text-warning-strong" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-caption font-medium text-warning-strong">
            {winner.programName} · Cycle {winner.cycleNumber}
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            {winner.winnerAvatarUrl ? (
              <img
                src={winner.winnerAvatarUrl}
                alt=""
                className="size-8 rounded-full object-cover"
              />
            ) : (
              <span className="flex size-8 items-center justify-center rounded-full bg-warning-soft text-caption font-bold text-warning-strong">
                {(winner.winnerName ?? 'W').charAt(0)}
              </span>
            )}
            <div>
              <p className="font-semibold text-foreground">
                <Crown className="mr-1 inline-block size-3.5 text-warning-strong" />
                {winner.winnerName}
              </p>
              {winner.winnerJobTitle && (
                <p className="text-caption text-muted-foreground">{winner.winnerJobTitle}</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {winner.reason && (
        <p className="mt-3 line-clamp-3 text-body text-muted-foreground">
          &ldquo;{winner.reason.split('\n---\n')[0]}&rdquo;
        </p>
      )}

      <div className="mt-3 flex items-center gap-3 text-caption text-muted-foreground">
        {winner.announcedAt && (
          <span className="flex items-center gap-1">
            <Calendar className="size-3" />
            {new Date(winner.announcedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
          </span>
        )}
        {(winner.pointsAwarded ?? 0) > 0 && (
          <span className="flex items-center gap-1 text-warning-strong">
            <Trophy className="size-3" />
            {winner.pointsAwarded} pts
          </span>
        )}
      </div>
    </div>
  )
}
