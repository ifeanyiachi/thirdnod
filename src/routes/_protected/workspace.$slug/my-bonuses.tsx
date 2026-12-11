import { createFileRoute } from '@tanstack/react-router'
import { Zap, Coins } from 'lucide-react'
import { getReceivedBonuses } from '@/lib/workspace-bonus.functions'
import { Card } from '@/components/ui/card'
import { Avatar } from '@/components/ui/avatar'
import { PageHeader } from '@/components/workspace/page-header'
import { EmptyState } from '@/components/workspace/empty-state'

export const Route = createFileRoute('/_protected/workspace/$slug/my-bonuses')({
  loader: async ({ params }) => {
    const received = await getReceivedBonuses({
      data: { slug: params.slug, limit: 50 },
    })
    return { received }
  },
  component: MyBonusesPage,
})

function MyBonusesPage() {
  const { received } = Route.useLoaderData()

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 py-8 sm:px-8">
        <PageHeader
          title="My Bonuses"
          subtitle="Bonuses you’ve received from your team"
          className="mb-8"
        />

        {received.length === 0 ? (
          <EmptyState
            icon={Zap}
            title="No bonuses received yet"
            description="Bonuses you receive will show up here."
          />
        ) : (
          <div className="space-y-3">
            {received.map((b) => {
              const name = b.senderDisplayName || b.senderName
              return (
                <Card key={b.id} className="flex items-center gap-4 px-5 py-3.5">
                  <Avatar src={b.senderImage} name={name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-body font-medium text-foreground">
                      {name}
                    </p>
                    {b.reason && (
                      <p className="mt-0.5 truncate text-caption text-muted-foreground">
                        {b.reason}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="inline-flex items-center gap-1 text-body font-semibold tabular-nums text-warning-strong">
                      <Coins className="size-3.5" />
                      {b.points} pts
                    </p>
                    <p className="mt-0.5 text-micro text-muted-foreground">
                      {b.createdAt
                        ? new Date(b.createdAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })
                        : ''}
                    </p>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
