export type WorkspaceCtx = {
  slug: string
  name: string
  description: string | null
  brandColor: string | null
  logoUrl: string | null
  subscriptionPlan: string | null
  ownerId: string
  allowPublicWall: boolean | null
  showLeaderboard: boolean | null
  joinLinkEnabled: boolean | null
  joinLinkToken: string | null
  defaultJoinRole: string | null
  allowedEmailDomains: string[] | null
  autoCelebrateBirthdays: boolean | null
  autoCelebrateAnniversaries: boolean | null
  celebrationMode: string | null
  recognitionMode: string | null
  pointValue: string | null
  monthlyPointsAllowance: number | null
  voteCostMode: string | null
  maxVotesPerRecognition: number | null
  pointsExpireMonths: number | null
  peerRecognitionPointsRequirement: string | null
  allowMemberCardCreation: boolean | null
  dashboardConfig: {
    showNodsSent?: boolean
    showNodsReceived?: boolean
    showTotalRecognition?: boolean
    showMemberCount?: boolean
    showUpcomingMilestones?: boolean
    showMilestoneLeaderboard?: boolean
    showRecentNods?: boolean
  } | null
}

export const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-ring/50'
