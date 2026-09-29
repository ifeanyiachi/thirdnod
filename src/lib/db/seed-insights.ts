/**
 * Seed script for insights/analytics test data.
 * Run: pnpm tsx --env-file=.env src/lib/db/seed-insights.ts
 *
 * Idempotent: deletes all seeded data (nods with metadata.seeded=true,
 * activity snapshots, departures, awards, badges, bonuses, etc.)
 * then re-inserts fresh data.
 */
import { neon } from '@neondatabase/serverless'
import crypto from 'crypto'

const DATABASE_URL = process.env.DATABASE_URL!
const sql = neon(DATABASE_URL)

const WORKSPACE_ID = 'a2c5c0b3-679d-4fac-a9d6-8a6047e23e1c'

// Date range: 5 weeks ending today (July 19, 2026)
const END_DATE = new Date('2026-07-19T23:59:59Z')
const START_DATE = new Date('2026-06-14T00:00:00Z')

function randomDate(start: Date, end: Date): Date {
  return new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()))
}

function weekStart(weeksAgo: number): string {
  const d = new Date(END_DATE)
  d.setDate(d.getDate() - weeksAgo * 7)
  d.setDate(d.getDate() - d.getDay() + 1) // Monday
  return d.toISOString().split('T')[0]
}

function randomItem<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function uuid(): string {
  return crypto.randomUUID()
}

const RECOGNITION_MESSAGES = [
  'Great job on the quarterly presentation — your data storytelling really landed with the exec team.',
  'Thanks for jumping in to help debug the payment integration issue at 11pm. True team player.',
  'Your onboarding guide for new hires is incredibly thorough. It will save us weeks of ramp-up time.',
  'Loved how you handled that difficult client call yesterday. Calm, professional, and empathetic.',
  'The new dashboard design is stunning. Clean, intuitive, and the stakeholders are thrilled.',
  'You went above and beyond mentoring the interns this summer. They speak so highly of you.',
  'Your code review feedback is always constructive and educational. Makes the whole team better.',
  'Thanks for organizing the team offsite. Every detail was perfect and the team morale boost was real.',
  'The automation you built for the reporting pipeline saves us 4 hours every week. Game changer.',
  'Your customer research synthesis was so clear that product made a decision the same day.',
  'Appreciate you staying late to help with the release. Your reliability is unmatched.',
  'The workshop you led on accessibility best practices was eye-opening. Already applying it.',
  'Your positive energy in standup every morning lifts the whole team. Never underestimate that impact.',
  'Thanks for flagging that security vulnerability before it hit production. Saved us big.',
  'The competitive analysis you put together was the most thorough I have ever seen. Incredible work.',
  'You handled the scope change with such grace. Pivoted the sprint without missing a beat.',
  'Your documentation of the API endpoints is a gift to every developer who comes after you.',
  'The way you broke down that complex problem for the non-technical stakeholders was masterful.',
  'Thanks for covering my OOO last week. Came back to zero fires — that is rare and appreciated.',
  'Your initiative on the sustainability project shows real leadership. Proud to work alongside you.',
  'The A/B test framework you built is already generating insights we never had before.',
  'Your patience with cross-team alignment meetings is legendary. You keep everyone on track.',
  'Thanks for the honest feedback in retro. It takes courage and it made us better.',
  'The migration plan you drafted is bulletproof. Zero downtime, zero data loss. Chef kiss.',
  'Your mentorship over the past quarter helped me grow more than the previous year combined.',
  'Love how you always bring snacks to late meetings. Small gesture, huge morale impact.',
  'The error handling improvements you shipped cut our support tickets by 30%. Numbers dont lie.',
  'Your presentation at the all-hands inspired three people to volunteer for the DEI committee.',
  'Thanks for being the first to welcome new team members. You make people feel they belong.',
  'The performance optimization work you did shaved 2 seconds off page load. Users notice that.',
]

const COMMENT_MESSAGES = [
  'So well deserved! 🎉',
  'Couldn\'t agree more — amazing work!',
  'This is what teamwork looks like 💪',
  'Keep being awesome!',
  'Totally earned this recognition.',
  'I saw this firsthand and can vouch — incredible effort.',
  'The whole team benefits from work like this.',
  'Inspiring! Sets the bar high.',
  'Well said — they really did go above and beyond.',
  'Love seeing this kind of recognition!',
]

const MILESTONE_MESSAGES = [
  'Happy birthday! Hope you have an amazing day! 🎂',
  'Wishing you the best on your special day!',
  'Happy work anniversary! Time flies when you are making an impact.',
  'Congrats on another year — we are lucky to have you!',
  'Here is to many more years of greatness together!',
  'Happy birthday — enjoy your day off!',
  'Another year, another level of awesome. Happy anniversary!',
  'Cheers to you on this milestone! 🥂',
]

const EMOJIS = ['❤️', '🔥', '👏', '🎉', '💪']

async function main() {
  console.log('🧹 Cleaning up previous seed data...')

  // Delete in correct order to respect FK constraints
  await sql.query(`DELETE FROM bonuses WHERE workspace_id = $1`, [WORKSPACE_ID])
  await sql.query(`DELETE FROM manager_bonus_budgets WHERE workspace_id = $1`, [WORKSPACE_ID])
  await sql.query(`DELETE FROM workspace_bonus_settings WHERE workspace_id = $1`, [WORKSPACE_ID])
  await sql.query(`DELETE FROM member_badges WHERE member_id IN (SELECT id FROM workspace_members WHERE workspace_id = $1)`, [WORKSPACE_ID])
  await sql.query(`DELETE FROM badge_definitions WHERE workspace_id = $1`, [WORKSPACE_ID])
  await sql.query(`DELETE FROM award_programs WHERE workspace_id = $1`, [WORKSPACE_ID])
  await sql.query(`DELETE FROM member_departures WHERE workspace_id = $1`, [WORKSPACE_ID])
  await sql.query(`DELETE FROM member_activity_snapshots WHERE workspace_id = $1`, [WORKSPACE_ID])
  // points_transactions references nods, so delete first
  await sql.query(`DELETE FROM points_transactions WHERE workspace_id = $1`, [WORKSPACE_ID])
  // recognition_votes also references nods
  await sql.query(`DELETE FROM recognition_votes WHERE workspace_id = $1`, [WORKSPACE_ID])
  await sql.query(`DELETE FROM nods WHERE workspace_id = $1`, [WORKSPACE_ID])
  // nod_value_tags references workspace_values
  await sql.query(`DELETE FROM workspace_values WHERE workspace_id = $1`, [WORKSPACE_ID])
  await sql.query(`DELETE FROM org_team_members WHERE team_id IN (SELECT id FROM org_teams WHERE workspace_id = $1)`, [WORKSPACE_ID])
  await sql.query(`DELETE FROM org_teams WHERE workspace_id = $1`, [WORKSPACE_ID])
  await sql.query(`DELETE FROM departments WHERE workspace_id = $1`, [WORKSPACE_ID])
  await sql.query(`DELETE FROM milestone_events WHERE workspace_id = $1`, [WORKSPACE_ID])

  console.log('✅ Cleanup complete')

  // ── Get existing members ──────────────────────────────────────────
  const membersResult = await sql.query(
    `SELECT wm.id, wm.department, wm.role, u.id as user_id, u.name
     FROM workspace_members wm JOIN users u ON u.id = wm.user_id
     WHERE wm.workspace_id = $1 AND wm.status = 'active'`,
    [WORKSPACE_ID]
  )
  const members = membersResult as Array<{ id: string; department: string; role: string; user_id: string; name: string }>
  console.log(`📋 Found ${members.length} existing members`)

  // ── Create Departments ────────────────────────────────────────────
  console.log('🏢 Creating departments...')
  const deptNames = ['Engineering', 'Product', 'Design', 'Marketing', 'Sales', 'Customer Success', 'Finance', 'HR', 'Operations', 'Legal']
  const deptIds: Record<string, string> = {}

  for (const name of deptNames) {
    const id = uuid()
    deptIds[name] = id
    await sql.query(
      `INSERT INTO departments (id, workspace_id, name) VALUES ($1, $2, $3)`,
      [id, WORKSPACE_ID, name]
    )
  }

  // Assign department_id to members based on their department text field
  for (const m of members) {
    if (m.department && deptIds[m.department]) {
      await sql.query(
        `UPDATE workspace_members SET department_id = $1 WHERE id = $2`,
        [deptIds[m.department], m.id]
      )
    }
  }

  // Assign managers: first member in each dept with role=manager, or pick first member
  const managers: Record<string, string> = {}
  for (const dept of deptNames) {
    const mgr = members.find(m => m.department === dept && m.role === 'manager')
      || members.find(m => m.department === dept)
    if (mgr) {
      managers[dept] = mgr.id
      await sql.query(`UPDATE workspace_members SET role = 'manager' WHERE id = $1`, [mgr.id])
      // Set department head
      await sql.query(`UPDATE departments SET head_member_id = $1 WHERE id = $2`, [mgr.id, deptIds[dept]])
    }
  }

  // Assign manager_member_id to non-manager members
  for (const m of members) {
    if (m.department && managers[m.department] && managers[m.department] !== m.id) {
      await sql.query(
        `UPDATE workspace_members SET manager_member_id = $1 WHERE id = $2`,
        [managers[m.department], m.id]
      )
    }
  }

  // Set employment dates and birthdays
  for (let i = 0; i < members.length; i++) {
    const empStart = new Date('2024-01-01')
    empStart.setMonth(empStart.getMonth() + Math.floor(Math.random() * 24))
    // Some birthdays within next 30 days for milestone widget
    let dob: string | null = null
    if (i < 4) {
      const upcoming = new Date(END_DATE)
      upcoming.setDate(upcoming.getDate() + Math.floor(Math.random() * 25) + 1)
      dob = `1990-${String(upcoming.getMonth() + 1).padStart(2, '0')}-${String(upcoming.getDate()).padStart(2, '0')}`
    } else if (i < 15) {
      dob = `${1985 + Math.floor(Math.random() * 10)}-${String(Math.floor(Math.random() * 12) + 1).padStart(2, '0')}-${String(Math.floor(Math.random() * 28) + 1).padStart(2, '0')}`
    }
    await sql.query(
      `UPDATE workspace_members SET employment_start_date = $1, date_of_birth = $2 WHERE id = $3`,
      [empStart.toISOString().split('T')[0], dob, members[i].id]
    )
  }

  // ── Create Org Teams (cross-functional) ────────────────────────────
  console.log('👥 Creating org teams...')
  const teamsData = [
    { name: 'Growth Squad', depts: ['Marketing', 'Sales', 'Product'] },
    { name: 'Platform Team', depts: ['Engineering', 'Design', 'Product'] },
    { name: 'Customer Experience', depts: ['Customer Success', 'Design', 'Product'] },
    { name: 'Revenue Ops', depts: ['Sales', 'Finance', 'Operations'] },
    { name: 'People & Culture', depts: ['HR', 'Legal', 'Operations'] },
  ]

  for (const team of teamsData) {
    const teamId = uuid()
    const leadMember = members.find(m => m.department === team.depts[0] && m.role === 'manager') || members.find(m => m.department === team.depts[0])
    await sql.query(
      `INSERT INTO org_teams (id, workspace_id, name, description, created_by_member_id) VALUES ($1, $2, $3, $4, $5)`,
      [teamId, WORKSPACE_ID, team.name, `Cross-functional ${team.name} team`, leadMember?.id || null]
    )

    // Add 4-8 members from the relevant departments
    const teamMembers = members.filter(m => team.depts.includes(m.department)).slice(0, 8)
    for (let ti = 0; ti < teamMembers.length; ti++) {
      const role = ti === 0 ? 'lead' : 'member'
      await sql.query(
        `INSERT INTO org_team_members (id, team_id, member_id, role) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
        [uuid(), teamId, teamMembers[ti].id, role]
      )
    }
  }

  // ── Create Workspace Values ───────────────────────────────────────
  console.log('💎 Creating workspace values...')
  const valuesData = [
    { name: 'Teamwork', emoji: '🤝', color: '#3b82f6' },
    { name: 'Innovation', emoji: '💡', color: '#f59e0b' },
    { name: 'Customer Focus', emoji: '⭐', color: '#10b981' },
    { name: 'Integrity', emoji: '🛡️', color: '#6366f1' },
    { name: 'Growth Mindset', emoji: '🌱', color: '#8b5cf6' },
    { name: 'Ownership', emoji: '🔑', color: '#ec4899' },
  ]
  const valueIds: string[] = []
  for (const v of valuesData) {
    const id = uuid()
    valueIds.push(id)
    await sql.query(
      `INSERT INTO workspace_values (id, workspace_id, name, description, emoji, color, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, true)`,
      [id, WORKSPACE_ID, v.name, `Our ${v.name.toLowerCase()} value`, v.emoji, v.color]
    )
  }

  // ── Create Badge Definitions ──────────────────────────────────────
  console.log('🏅 Creating badge definitions...')
  const badgesData = [
    { name: 'First Recognition', emoji: '⭐', category: 'automatic', trigger: { type: 'recognition_given_count', threshold: 1 } },
    { name: 'On Fire', emoji: '🔥', category: 'automatic', trigger: { type: 'streak_length', threshold: 3 } },
    { name: 'Consistent', emoji: '💪', category: 'automatic', trigger: { type: 'streak_length', threshold: 8 } },
    { name: 'Top Recognizer', emoji: '🏆', category: 'automatic', trigger: { type: 'recognition_given_count', threshold: 50 } },
    { name: 'Most Loved', emoji: '❤️', category: 'automatic', trigger: { type: 'recognition_received_count', threshold: 25 } },
    { name: 'Value Champion', emoji: '🌟', category: 'automatic', trigger: { type: 'value_tag_count', threshold: 20 } },
    { name: 'Connector', emoji: '🤝', category: 'manual', trigger: null },
    { name: 'Rising Star', emoji: '🚀', category: 'manual', trigger: null },
  ]
  const badgeIds: string[] = []
  for (let i = 0; i < badgesData.length; i++) {
    const id = uuid()
    badgeIds.push(id)
    const b = badgesData[i]
    await sql.query(
      `INSERT INTO badge_definitions (id, workspace_id, name, emoji, category, trigger_rule, is_active, display_order)
       VALUES ($1, $2, $3, $4, $5, $6, true, $7)`,
      [id, WORKSPACE_ID, b.name, b.emoji, b.category, b.trigger ? JSON.stringify(b.trigger) : null, i + 1]
    )
  }

  // ── Create Nods ───────────────────────────────────────────────────
  console.log('📝 Creating nods (150)...')

  // Weight distribution: recent weeks have more nods
  const weekWeights = [0.12, 0.15, 0.18, 0.25, 0.30] // week 5 ago → this week

  // Top givers (send lots) and gap members (send nothing)
  const topGiverIds = members.slice(0, 8).map(m => m.id)
  const gapSenderIds = members.slice(-5).map(m => m.id)
  const topReceiverIds = members.slice(5, 13).map(m => m.id)
  const gapReceiverIds = members.slice(-8, -5).map(m => m.id)

  const activeSenders = members.filter(m => !gapSenderIds.includes(m.id))
  const activeReceivers = members.filter(m => !gapReceiverIds.includes(m.id))

  interface NodRecord { id: string; senderId: string; recipientMemberId: string; recipientUserId: string; publishedAt: Date }
  const createdNods: NodRecord[] = []

  for (let i = 0; i < 150; i++) {
    // Pick week based on weights
    const r = Math.random()
    let weekIdx = 0
    let cumulative = 0
    for (let w = 0; w < weekWeights.length; w++) {
      cumulative += weekWeights[w]
      if (r <= cumulative) { weekIdx = w; break }
    }
    const weeksAgo = 4 - weekIdx
    const weekStartDate = new Date(END_DATE)
    weekStartDate.setDate(weekStartDate.getDate() - (weeksAgo * 7) - 6)
    const weekEndDate = new Date(weekStartDate)
    weekEndDate.setDate(weekEndDate.getDate() + 6)
    if (weekEndDate > END_DATE) weekEndDate.setTime(END_DATE.getTime())
    const publishedAt = randomDate(weekStartDate, weekEndDate)

    // Pick sender (weighted toward top givers)
    let sender: typeof members[0]
    if (Math.random() < 0.4) {
      sender = randomItem(members.filter(m => topGiverIds.includes(m.id))) || randomItem(activeSenders)
    } else {
      sender = randomItem(activeSenders)
    }

    // Pick recipient (weighted toward top receivers, never same as sender)
    let recipient: typeof members[0]
    if (Math.random() < 0.35) {
      recipient = randomItem(members.filter(m => topReceiverIds.includes(m.id))) || randomItem(activeReceivers)
    } else {
      recipient = randomItem(activeReceivers)
    }
    if (recipient.id === sender.id) {
      recipient = activeReceivers.find(m => m.id !== sender.id) || activeReceivers[0]
    }

    const nodId = uuid()
    const isHighlight = i < 10
    const hasPoints = Math.random() < 0.6
    const points = hasPoints ? Math.floor(Math.random() * 46) + 5 : null

    await sql.query(
      `INSERT INTO nods (id, sender_id, workspace_id, status, post_type, message_body, points_per_recipient, metadata, published_at, created_at, approval_status)
       VALUES ($1, $2, $3, 'published', $4, $5, $6, '{"seeded": true}'::jsonb, $7, $7, $8)`,
      [
        nodId,
        sender.user_id,
        WORKSPACE_ID,
        isHighlight ? 'highlight' : 'peer_recognition',
        RECOGNITION_MESSAGES[i % RECOGNITION_MESSAGES.length],
        points,
        publishedAt.toISOString(),
        isHighlight ? 'approved' : null,
      ]
    )

    // Nod recipient
    await sql.query(
      `INSERT INTO nod_recipients (id, nod_id, recipient_name, email, recipient_user_id, claimed_by_user_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $5, $6)`,
      [uuid(), nodId, recipient.name, null, recipient.user_id, publishedAt.toISOString()]
    )

    // Value tags (1-2 per nod, heavily favor first 3 values, rarely use Integrity)
    const numTags = Math.random() < 0.6 ? 1 : 2
    const usedValues = new Set<number>()
    for (let t = 0; t < numTags; t++) {
      let vidx: number
      const vr = Math.random()
      if (vr < 0.30) vidx = 0 // Teamwork - most popular
      else if (vr < 0.55) vidx = 1 // Innovation
      else if (vr < 0.72) vidx = 2 // Customer Focus
      else if (vr < 0.78) vidx = 3 // Integrity - gap trigger (rare)
      else if (vr < 0.90) vidx = 4 // Growth Mindset
      else vidx = 5 // Ownership
      if (!usedValues.has(vidx)) {
        usedValues.add(vidx)
        await sql.query(
          `INSERT INTO nod_value_tags (id, nod_id, workspace_value_id, created_at) VALUES ($1, $2, $3, $4)`,
          [uuid(), nodId, valueIds[vidx], publishedAt.toISOString()]
        )
      }
    }

    createdNods.push({ id: nodId, senderId: sender.user_id, recipientMemberId: recipient.id, recipientUserId: recipient.user_id, publishedAt })
  }

  // ── Nod Reactions (~200) ──────────────────────────────────────────
  console.log('❤️ Creating reactions (200)...')
  for (let i = 0; i < 200; i++) {
    const nod = randomItem(createdNods)
    const reactor = randomItem(members)
    if (reactor.user_id === nod.senderId) continue
    await sql.query(
      `INSERT INTO nod_reactions (id, nod_id, user_id, emoji, created_at) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT DO NOTHING`,
      [uuid(), nod.id, reactor.user_id, randomItem(EMOJIS), new Date(nod.publishedAt.getTime() + Math.random() * 86400000 * 3).toISOString()]
    )
  }

  // Update reaction counts on nods
  await sql.query(
    `UPDATE nods SET reaction_count = (SELECT count(*) FROM nod_reactions WHERE nod_id = nods.id)
     WHERE workspace_id = $1 AND (metadata->>'seeded')::text = 'true'`,
    [WORKSPACE_ID]
  )

  // ── Nod Comments (~80) ────────────────────────────────────────────
  console.log('💬 Creating comments (80)...')
  for (let i = 0; i < 80; i++) {
    const nod = randomItem(createdNods)
    const commenter = randomItem(members)
    await sql.query(
      `INSERT INTO nod_responses (id, nod_id, user_id, response_body, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $5)`,
      [uuid(), nod.id, commenter.user_id, COMMENT_MESSAGES[i % COMMENT_MESSAGES.length], new Date(nod.publishedAt.getTime() + Math.random() * 86400000 * 2).toISOString()]
    )
  }

  // Update comment counts
  await sql.query(
    `UPDATE nods SET comment_count = (SELECT count(*) FROM nod_responses WHERE nod_id = nods.id)
     WHERE workspace_id = $1 AND (metadata->>'seeded')::text = 'true'`,
    [WORKSPACE_ID]
  )

  // ── Recognition Votes/Boosts (~60) ────────────────────────────────
  console.log('🚀 Creating boosts (60)...')
  for (let i = 0; i < 60; i++) {
    const nod = randomItem(createdNods)
    const voter = randomItem(members)
    const pts = Math.floor(Math.random() * 5) + 1
    await sql.query(
      `INSERT INTO recognition_votes (id, workspace_id, nod_id, voter_member_id, points_awarded, created_at) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT DO NOTHING`,
      [uuid(), WORKSPACE_ID, nod.id, voter.id, pts, new Date(nod.publishedAt.getTime() + Math.random() * 86400000 * 2).toISOString()]
    )
  }

  // Update boost counts
  await sql.query(
    `UPDATE nods SET
       boost_count = (SELECT count(*) FROM recognition_votes WHERE nod_id = nods.id),
       boost_points_total = COALESCE((SELECT sum(points_awarded) FROM recognition_votes WHERE nod_id = nods.id), 0)
     WHERE workspace_id = $1 AND (metadata->>'seeded')::text = 'true'`,
    [WORKSPACE_ID]
  )

  // ── Points Transactions (~200) ────────────────────────────────────
  console.log('💰 Creating points transactions (200)...')
  for (let i = 0; i < 200; i++) {
    const member = randomItem(members)
    const typeR = Math.random()
    let txType: string
    let pts: number
    let balanceType: string
    if (typeR < 0.2) { txType = 'allowance_grant'; pts = 100; balanceType = 'allowance' }
    else if (typeR < 0.45) { txType = 'given'; pts = -(Math.floor(Math.random() * 30) + 5); balanceType = 'allowance' }
    else if (typeR < 0.70) { txType = 'received'; pts = Math.floor(Math.random() * 30) + 5; balanceType = 'redeemable' }
    else if (typeR < 0.85) { txType = 'redeemed'; pts = -(Math.floor(Math.random() * 50) + 10); balanceType = 'redeemable' }
    else { txType = 'highlight_received'; pts = Math.floor(Math.random() * 40) + 10; balanceType = 'redeemable' }

    const txDate = randomDate(START_DATE, END_DATE)
    const relatedNod = (txType === 'given' || txType === 'received') ? randomItem(createdNods).id : null

    await sql.query(
      `INSERT INTO points_transactions (id, workspace_id, member_id, balance_type, type, points, nod_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [uuid(), WORKSPACE_ID, member.id, balanceType, txType, pts, relatedNod, txDate.toISOString()]
    )
  }

  // ── Milestone Events + Messages ───────────────────────────────────
  console.log('🎂 Creating milestone events (10)...')
  const milestoneTypes = ['birthday', 'work_anniversary']
  for (let i = 0; i < 10; i++) {
    const member = members[i + 2] // skip admins
    const mType = milestoneTypes[i % 2]
    const eventDate = randomDate(START_DATE, END_DATE)
    const eventId = uuid()

    await sql.query(
      `INSERT INTO milestone_events (id, workspace_id, member_id, type, event_date, years_of_service, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'completed', $7)`,
      [eventId, WORKSPACE_ID, member.id, mType, eventDate.toISOString().split('T')[0], mType === 'work_anniversary' ? Math.floor(Math.random() * 5) + 1 : null, eventDate.toISOString()]
    )

    // 3-5 messages per event (unique author per event due to constraint)
    const numMessages = Math.floor(Math.random() * 3) + 3
    const messageIds: string[] = []
    const usedAuthors = new Set<string>()
    for (let j = 0; j < numMessages; j++) {
      const author = members[(i * 5 + j + 10) % members.length]
      if (usedAuthors.has(author.id)) continue
      usedAuthors.add(author.id)
      const msgId = uuid()
      messageIds.push(msgId)
      await sql.query(
        `INSERT INTO milestone_messages (id, milestone_event_id, author_member_id, message_body, created_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [msgId, eventId, author.id, MILESTONE_MESSAGES[j % MILESTONE_MESSAGES.length], new Date(eventDate.getTime() + j * 3600000).toISOString()]
      )
    }

    // 1-2 reactions per message
    for (const msgId of messageIds) {
      const numReactions = Math.floor(Math.random() * 2) + 1
      for (let r = 0; r < numReactions; r++) {
        const reactor = members[(i * 3 + r + 20) % members.length]
        await sql.query(
          `INSERT INTO milestone_message_reactions (id, message_id, member_id, emoji, created_at)
           VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
          [uuid(), msgId, reactor.id, randomItem(EMOJIS), new Date(eventDate.getTime() + (r + 1) * 7200000).toISOString()]
        )
      }
    }
  }

  // ── Member Activity Snapshots (5 weeks × all members) ─────────────
  console.log('📊 Creating activity snapshots (5 weeks)...')
  const _tiers = ['thriving', 'healthy', 'cooling', 'at_risk', 'disengaged'] as const
  for (let w = 0; w < 5; w++) {
    const ws = weekStart(4 - w)
    for (let mi = 0; mi < members.length; mi++) {
      const m = members[mi]
      // Base engagement: top givers high, gap senders low
      let baseScore: number
      if (topGiverIds.includes(m.id)) baseScore = 70 + Math.random() * 30
      else if (gapSenderIds.includes(m.id)) baseScore = 5 + Math.random() * 25
      else baseScore = 30 + Math.random() * 50

      // Add slight trend (engagement grows over weeks for most)
      const score = Math.min(100, Math.max(0, baseScore + w * 2 + (Math.random() * 10 - 5)))
      let tier: typeof _tiers[number]
      if (score >= 80) tier = 'thriving'
      else if (score >= 60) tier = 'healthy'
      else if (score >= 40) tier = 'cooling'
      else if (score >= 20) tier = 'at_risk'
      else tier = 'disengaged'

      // Decline flag for some members in recent weeks
      let declineFlag: string | null = null
      if (gapSenderIds.includes(m.id) && w >= 3) {
        declineFlag = 'score_drop'
      }

      await sql.query(
        `INSERT INTO member_activity_snapshots (id, workspace_id, member_id, week_start, nods_sent, nods_received, reactions_given, comments_given, points_given, points_received, votes_given, milestone_contributions, badges_earned, current_streak, engagement_score, engagement_tier, decline_flag, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, NOW())
         ON CONFLICT (member_id, week_start) DO UPDATE SET engagement_score = $15, engagement_tier = $16, decline_flag = $17`,
        [
          uuid(), WORKSPACE_ID, m.id, ws,
          Math.floor(Math.random() * 4), // nods_sent
          Math.floor(Math.random() * 3), // nods_received
          Math.floor(Math.random() * 6), // reactions_given
          Math.floor(Math.random() * 3), // comments_given
          Math.floor(Math.random() * 30), // points_given
          Math.floor(Math.random() * 30), // points_received
          Math.floor(Math.random() * 4), // votes_given
          Math.floor(Math.random() * 2), // milestone_contributions
          Math.floor(Math.random() * 2), // badges_earned
          Math.floor(Math.random() * 6), // current_streak
          score.toFixed(2),
          tier,
          declineFlag,
        ]
      )
    }
  }

  // Update member engagement scores to latest snapshot values
  await sql.query(
    `UPDATE workspace_members wm SET
       last_engagement_score = sub.score,
       last_engagement_tier = sub.tier
     FROM (
       SELECT DISTINCT ON (member_id) member_id, engagement_score as score, engagement_tier as tier
       FROM member_activity_snapshots
       WHERE workspace_id = $1
       ORDER BY member_id, week_start DESC
     ) sub
     WHERE wm.id = sub.member_id`,
    [WORKSPACE_ID]
  )

  // ── Member Departures (5) ─────────────────────────────────────────
  console.log('👋 Creating departures (5)...')
  const departureTypes = ['resigned', 'terminated', 'contract_ended', 'resigned', 'resigned'] as const
  const departureTiers = ['at_risk', 'disengaged', 'cooling', 'at_risk', 'healthy'] as const
  for (let i = 0; i < 5; i++) {
    const depDate = randomDate(new Date('2026-04-01'), END_DATE)
    const deptName = deptNames[i % deptNames.length]
    await sql.query(
      `INSERT INTO member_departures (id, workspace_id, member_id, user_id, departure_type, departure_date, reason, department_id, department_name, job_title, tenure_months, last_engagement_tier, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())`,
      [
        uuid(),
        WORKSPACE_ID,
        members[members.length - 1 - i].id, // use last members as departed
        members[members.length - 1 - i].user_id,
        departureTypes[i],
        depDate.toISOString().split('T')[0],
        i === 1 ? 'Performance issues' : 'Better opportunity',
        deptIds[deptName],
        deptName,
        'Former Employee',
        Math.floor(Math.random() * 22) + 3,
        departureTiers[i],
      ]
    )
  }

  // ── Award Programs (2) + Cycles + Nominations + Votes ─────────────
  console.log('🏆 Creating award programs...')
  const adminMember = members.find(m => m.role === 'workspace_admin') || members[0]

  for (let p = 0; p < 2; p++) {
    const programId = uuid()
    const cycleId = uuid()
    const isComplete = p === 1
    const programName = p === 0 ? 'Employee of the Month' : 'Innovation Award Q2'

    await sql.query(
      `INSERT INTO award_programs (id, workspace_id, name, description, status, selection_mode, recurrence, max_nominations_per_member, current_cycle_id, created_by_member_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())`,
      [programId, WORKSPACE_ID, programName, `Our ${programName} program`, isComplete ? 'archived' : 'active', 'open_vote', p === 0 ? 'monthly' : 'quarterly', 2, cycleId, adminMember.id]
    )

    const nomStart = new Date(START_DATE)
    const nomEnd = new Date(nomStart)
    nomEnd.setDate(nomEnd.getDate() + 14)
    const voteStart = new Date(nomEnd)
    const voteEnd = new Date(voteStart)
    voteEnd.setDate(voteEnd.getDate() + 7)

    const winnerId = isComplete ? members[5].id : null

    await sql.query(
      `INSERT INTO award_program_cycles (id, program_id, cycle_number, status, nomination_start_date, nomination_end_date, voting_start_date, voting_end_date, winner_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())`,
      [cycleId, programId, 1, isComplete ? 'completed' : 'voting_open', nomStart.toISOString(), nomEnd.toISOString(), voteStart.toISOString(), voteEnd.toISOString(), winnerId]
    )

    // 7-8 nominations per program (unique per nominator+nominee+cycle)
    const numNoms = 7 + p
    const nominationIds: string[] = []
    const usedPairs = new Set<string>()
    for (let n = 0; n < numNoms; n++) {
      const nominator = members[(p * 10 + n * 3) % members.length]
      const nominee = members[(p * 10 + n * 3 + 2) % members.length]
      const pairKey = `${nominator.id}-${nominee.id}`
      if (usedPairs.has(pairKey) || nominator.id === nominee.id) continue
      usedPairs.add(pairKey)

      const nomId = uuid()
      nominationIds.push(nomId)
      const isWinner = isComplete && n === 0

      await sql.query(
        `INSERT INTO award_nominations (id, cycle_id, nominator_member_id, nominee_member_id, reason, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
        [nomId, cycleId, nominator.id, nominee.id, `${nominee.name} consistently demonstrates excellence in their role.`, isWinner ? 'winner' : 'pending']
      )
    }

    // ~15 votes per program
    for (let v = 0; v < 15; v++) {
      const voter = members[(p * 20 + v * 2) % members.length]
      const nomination = randomItem(nominationIds)
      await sql.query(
        `INSERT INTO award_nomination_votes (id, nomination_id, voter_member_id, created_at)
         VALUES ($1, $2, $3, NOW()) ON CONFLICT DO NOTHING`,
        [uuid(), nomination, voter.id]
      )
    }
  }

  // ── Member Badges (~20) ───────────────────────────────────────────
  console.log('🎖️ Creating member badges (20)...')
  for (let i = 0; i < 20; i++) {
    const member = members[i % (members.length - 2) + 2] // skip admins
    const badge = badgeIds[i % badgeIds.length]
    const earnedAt = randomDate(START_DATE, END_DATE)
    await sql.query(
      `INSERT INTO member_badges (id, member_id, badge_definition_id, earned_at, created_at)
       VALUES ($1, $2, $3, $4, $4) ON CONFLICT DO NOTHING`,
      [uuid(), member.id, badge, earnedAt.toISOString()]
    )
  }

  // ── Bonuses ──────────────────────────────────────────────────
  console.log('💸 Creating bonus data...')

  // Settings
  await sql.query(
    `INSERT INTO workspace_bonus_settings (id, workspace_id, enabled, default_manager_budget, budget_period, max_per_bonus, min_per_bonus, require_reason)
     VALUES ($1, $2, true, 500, 'monthly', 200, 10, true)`,
    [uuid(), WORKSPACE_ID]
  )

  // Manager budgets
  const managerIds = Object.values(managers)
  for (const mgrId of managerIds) {
    await sql.query(
      `INSERT INTO manager_bonus_budgets (id, workspace_id, member_id, budget_allocated, budget_used, period_start, period_end)
       VALUES ($1, $2, $3, 500, $4, $5, $6)`,
      [uuid(), WORKSPACE_ID, mgrId, Math.floor(Math.random() * 300), '2026-07-01T00:00:00Z', '2026-07-31T23:59:59Z']
    )
  }

  // 12 bonuses
  for (let i = 0; i < 12; i++) {
    const mgrId = managerIds[i % managerIds.length]
    // Find a report of this manager
    const reports = members.filter(m => m.department && managers[m.department] === mgrId && m.id !== mgrId)
    const recipient = reports.length > 0 ? randomItem(reports) : randomItem(members.filter(m => m.id !== mgrId))
    const pts = Math.floor(Math.random() * 100) + 20
    const bonusDate = randomDate(START_DATE, END_DATE)

    await sql.query(
      `INSERT INTO bonuses (id, workspace_id, sender_member_id, recipient_member_id, points, reason, approval_status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'approved', $7)`,
      [uuid(), WORKSPACE_ID, mgrId, recipient.id, pts, 'Outstanding contribution this sprint', bonusDate.toISOString()]
    )
  }

  // ── Set monthly points allowance on workspace ─────────────────────
  await sql.query(
    `UPDATE workspaces SET monthly_points_allowance = 100 WHERE id = $1`,
    [WORKSPACE_ID]
  )

  console.log('')
  console.log('✅ Seed complete! Data summary:')
  console.log(`   • ${members.length} members across ${deptNames.length} departments`)
  console.log(`   • ${teamsData.length} cross-functional org teams`)
  console.log(`   • ${valuesData.length} workspace values`)
  console.log(`   • 150 nods (5 weeks, cross-department)`)
  console.log(`   • 200 reactions, 80 comments, 60 boosts`)
  console.log(`   • 200 points transactions`)
  console.log(`   • 10 milestone events with messages`)
  console.log(`   • ${members.length * 5} activity snapshots (5 weeks)`)
  console.log(`   • 5 departures`)
  console.log(`   • 2 award programs with nominations/votes`)
  console.log(`   • 20 badge awards`)
  console.log(`   • 12 bonuses`)
  console.log('')
  console.log('🔗 View insights at: /workspace/test-team-_27n/insights')
}

main().catch(e => { console.error('❌ Seed failed:', e); process.exit(1) })
