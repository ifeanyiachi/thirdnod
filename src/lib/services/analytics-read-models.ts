import { sql } from 'drizzle-orm'
import { db } from '../db'

export type AnalyticsMetricWindow = {
  from: string | Date
  to: string | Date
  workspaceId?: string
}

function formatDate(value: string | Date): string {
  if (typeof value === 'string') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new Error(`Invalid analytics date: ${value}`)
    }
    return value
  }

  return value.toISOString().slice(0, 10)
}

function validateWindow(window: AnalyticsMetricWindow) {
  const from = formatDate(window.from)
  const to = formatDate(window.to)
  if (from > to) throw new Error('Analytics window start must be before its end')
  return { from, to }
}

/**
 * Rebuilds the daily read models from transactional tables.
 *
 * The operation is intentionally idempotent. Rebuilding a day is safe after
 * a late write, a worker retry, or a historical backfill.
 */
export async function refreshAnalyticsReadModels(window: AnalyticsMetricWindow) {
  const { from, to } = validateWindow(window)
  const workspaceFilter = window.workspaceId
    ? sql`AND wm.workspace_id = ${window.workspaceId}`
    : sql``
  const workspaceIdsFilter = window.workspaceId
    ? sql`AND w.id = ${window.workspaceId}`
    : sql``
  const nodWorkspaceFilter = window.workspaceId
    ? sql`AND n.workspace_id = ${window.workspaceId}`
    : sql``
  const reactionWorkspaceFilter = window.workspaceId
    ? sql`AND n.workspace_id = ${window.workspaceId}`
    : sql``
  const pointsWorkspaceFilter = window.workspaceId
    ? sql`AND pt.workspace_id = ${window.workspaceId}`
    : sql``
  const voteWorkspaceFilter = window.workspaceId
    ? sql`AND rv.workspace_id = ${window.workspaceId}`
    : sql``

  return db.transaction(async (tx) => {
    await tx.execute(sql`
      WITH
        dates AS (
          SELECT generate_series(${from}::date, ${to}::date, interval '1 day')::date AS metric_date
        ),
        members AS (
          SELECT wm.id AS member_id, wm.workspace_id, wm.user_id
          FROM workspace_members wm
          WHERE true ${workspaceFilter}
        ),
        sent AS (
          SELECT n.workspace_id, m.member_id, n.published_at::date AS metric_date, count(*)::int AS value
          FROM nods n
          INNER JOIN members m ON m.workspace_id = n.workspace_id AND m.user_id = n.sender_id
          WHERE n.status = 'published'
            AND n.deleted_at IS NULL
            AND n.published_at >= ${from}::date
            AND n.published_at < (${to}::date + interval '1 day')
            ${nodWorkspaceFilter}
          GROUP BY n.workspace_id, m.member_id, n.published_at::date
        ),
        received AS (
          SELECT n.workspace_id, m.member_id, n.published_at::date AS metric_date, count(*)::int AS value
          FROM nod_recipients nr
          INNER JOIN nods n ON n.id = nr.nod_id
          INNER JOIN members m
            ON m.workspace_id = n.workspace_id
            AND m.user_id = coalesce(nr.claimed_by_user_id, nr.recipient_user_id)
          WHERE n.status = 'published'
            AND n.deleted_at IS NULL
            AND n.published_at >= ${from}::date
            AND n.published_at < (${to}::date + interval '1 day')
            ${nodWorkspaceFilter}
          GROUP BY n.workspace_id, m.member_id, n.published_at::date
        ),
        reactions AS (
          SELECT n.workspace_id, m.member_id, r.created_at::date AS metric_date, count(*)::int AS value
          FROM nod_reactions r
          INNER JOIN nods n ON n.id = r.nod_id
          INNER JOIN members m ON m.workspace_id = n.workspace_id AND m.user_id = r.user_id
          WHERE n.status = 'published'
            AND n.deleted_at IS NULL
            AND r.created_at >= ${from}::date
            AND r.created_at < (${to}::date + interval '1 day')
            ${reactionWorkspaceFilter}
          GROUP BY n.workspace_id, m.member_id, r.created_at::date
        ),
        comments AS (
          SELECT n.workspace_id, m.member_id, r.created_at::date AS metric_date, count(*)::int AS value
          FROM nod_responses r
          INNER JOIN nods n ON n.id = r.nod_id
          INNER JOIN members m ON m.workspace_id = n.workspace_id AND m.user_id = r.user_id
          WHERE n.status = 'published'
            AND n.deleted_at IS NULL
            AND r.created_at >= ${from}::date
            AND r.created_at < (${to}::date + interval '1 day')
            ${reactionWorkspaceFilter}
          GROUP BY n.workspace_id, m.member_id, r.created_at::date
        ),
        points AS (
          SELECT
            pt.workspace_id,
            pt.member_id,
            pt.created_at::date AS metric_date,
            coalesce(sum(abs(pt.points)) FILTER (WHERE pt.balance_type = 'allowance' AND pt.type = 'given'), 0)::int AS points_given,
            coalesce(sum(pt.points) FILTER (WHERE pt.balance_type = 'redeemable' AND pt.type = 'received'), 0)::int AS points_received
          FROM points_transactions pt
          INNER JOIN members m ON m.workspace_id = pt.workspace_id AND m.member_id = pt.member_id
          WHERE pt.created_at >= ${from}::date
            AND pt.created_at < (${to}::date + interval '1 day')
            ${pointsWorkspaceFilter}
          GROUP BY pt.workspace_id, pt.member_id, pt.created_at::date
        ),
        votes AS (
          SELECT rv.workspace_id, rv.voter_member_id AS member_id, rv.created_at::date AS metric_date, count(*)::int AS value
          FROM recognition_votes rv
          INNER JOIN members m ON m.workspace_id = rv.workspace_id AND m.member_id = rv.voter_member_id
          WHERE rv.created_at >= ${from}::date
            AND rv.created_at < (${to}::date + interval '1 day')
            ${voteWorkspaceFilter}
          GROUP BY rv.workspace_id, rv.voter_member_id, rv.created_at::date
        ),
        milestones AS (
          SELECT m.workspace_id, m.member_id, mm.created_at::date AS metric_date, count(*)::int AS value
          FROM milestone_messages mm
          INNER JOIN members m ON m.member_id = mm.author_member_id
          WHERE mm.created_at >= ${from}::date
            AND mm.created_at < (${to}::date + interval '1 day')
          GROUP BY m.workspace_id, m.member_id, mm.created_at::date
        ),
        nominations AS (
          SELECT m.workspace_id, m.member_id, an.created_at::date AS metric_date, count(*)::int AS value
          FROM award_nominations an
          INNER JOIN members m ON m.member_id = an.nominator_member_id
          WHERE an.created_at >= ${from}::date
            AND an.created_at < (${to}::date + interval '1 day')
          GROUP BY m.workspace_id, m.member_id, an.created_at::date
        ),
        badges AS (
          SELECT m.workspace_id, m.member_id, mb.earned_at::date AS metric_date, count(*)::int AS value
          FROM member_badges mb
          INNER JOIN members m ON m.member_id = mb.member_id
          WHERE mb.earned_at >= ${from}::date
            AND mb.earned_at < (${to}::date + interval '1 day')
          GROUP BY m.workspace_id, m.member_id, mb.earned_at::date
        )
      INSERT INTO member_daily_metrics (
        workspace_id,
        member_id,
        metric_date,
        nods_sent,
        nods_received,
        reactions_given,
        comments_given,
        points_given,
        points_received,
        votes_given,
        milestone_contributions,
        nominations_submitted,
        badges_earned,
        updated_at
      )
      SELECT
        m.workspace_id,
        m.member_id,
        d.metric_date,
        coalesce(sent.value, 0),
        coalesce(received.value, 0),
        coalesce(reactions.value, 0),
        coalesce(comments.value, 0),
        coalesce(points.points_given, 0),
        coalesce(points.points_received, 0),
        coalesce(votes.value, 0),
        coalesce(milestones.value, 0),
        coalesce(nominations.value, 0),
        coalesce(badges.value, 0),
        now()
      FROM members m
      CROSS JOIN dates d
      LEFT JOIN sent ON sent.member_id = m.member_id AND sent.metric_date = d.metric_date
      LEFT JOIN received ON received.member_id = m.member_id AND received.metric_date = d.metric_date
      LEFT JOIN reactions ON reactions.member_id = m.member_id AND reactions.metric_date = d.metric_date
      LEFT JOIN comments ON comments.member_id = m.member_id AND comments.metric_date = d.metric_date
      LEFT JOIN points ON points.member_id = m.member_id AND points.metric_date = d.metric_date
      LEFT JOIN votes ON votes.member_id = m.member_id AND votes.metric_date = d.metric_date
      LEFT JOIN milestones ON milestones.member_id = m.member_id AND milestones.metric_date = d.metric_date
      LEFT JOIN nominations ON nominations.member_id = m.member_id AND nominations.metric_date = d.metric_date
      LEFT JOIN badges ON badges.member_id = m.member_id AND badges.metric_date = d.metric_date
      ON CONFLICT (member_id, metric_date) DO UPDATE SET
        workspace_id = excluded.workspace_id,
        nods_sent = excluded.nods_sent,
        nods_received = excluded.nods_received,
        reactions_given = excluded.reactions_given,
        comments_given = excluded.comments_given,
        points_given = excluded.points_given,
        points_received = excluded.points_received,
        votes_given = excluded.votes_given,
        milestone_contributions = excluded.milestone_contributions,
        nominations_submitted = excluded.nominations_submitted,
        badges_earned = excluded.badges_earned,
        updated_at = now()
    `)

    await tx.execute(sql`
      WITH
        dates AS (
          SELECT generate_series(${from}::date, ${to}::date, interval '1 day')::date AS metric_date
        ),
        scoped_workspaces AS (
          SELECT w.id AS workspace_id
          FROM workspaces w
          WHERE true ${workspaceIdsFilter}
        ),
        nod_activity AS (
          SELECT
            n.workspace_id,
            n.published_at::date AS metric_date,
            count(*)::int AS nods_published,
            count(DISTINCT n.sender_id)::int AS unique_givers
          FROM nods n
          WHERE n.status = 'published'
            AND n.deleted_at IS NULL
            AND n.published_at >= ${from}::date
            AND n.published_at < (${to}::date + interval '1 day')
            ${nodWorkspaceFilter}
          GROUP BY n.workspace_id, n.published_at::date
        ),
        receiver_activity AS (
          SELECT
            n.workspace_id,
            n.published_at::date AS metric_date,
            count(DISTINCT coalesce(nr.claimed_by_user_id, nr.recipient_user_id))::int AS unique_receivers
          FROM nod_recipients nr
          INNER JOIN nods n ON n.id = nr.nod_id
          WHERE n.status = 'published'
            AND n.deleted_at IS NULL
            AND n.published_at >= ${from}::date
            AND n.published_at < (${to}::date + interval '1 day')
            ${nodWorkspaceFilter}
          GROUP BY n.workspace_id, n.published_at::date
        ),
        reaction_activity AS (
          SELECT n.workspace_id, r.created_at::date AS metric_date, count(*)::int AS reactions
          FROM nod_reactions r
          INNER JOIN nods n ON n.id = r.nod_id
          WHERE n.status = 'published'
            AND n.deleted_at IS NULL
            AND r.created_at >= ${from}::date
            AND r.created_at < (${to}::date + interval '1 day')
            ${reactionWorkspaceFilter}
          GROUP BY n.workspace_id, r.created_at::date
        ),
        comment_activity AS (
          SELECT n.workspace_id, r.created_at::date AS metric_date, count(*)::int AS comments
          FROM nod_responses r
          INNER JOIN nods n ON n.id = r.nod_id
          WHERE n.status = 'published'
            AND n.deleted_at IS NULL
            AND r.created_at >= ${from}::date
            AND r.created_at < (${to}::date + interval '1 day')
            ${reactionWorkspaceFilter}
          GROUP BY n.workspace_id, r.created_at::date
        ),
        vote_activity AS (
          SELECT rv.workspace_id, rv.created_at::date AS metric_date, count(*)::int AS votes
          FROM recognition_votes rv
          WHERE rv.created_at >= ${from}::date
            AND rv.created_at < (${to}::date + interval '1 day')
            ${voteWorkspaceFilter}
          GROUP BY rv.workspace_id, rv.created_at::date
        ),
        points_activity AS (
          SELECT
            pt.workspace_id,
            pt.created_at::date AS metric_date,
            coalesce(sum(abs(pt.points)) FILTER (WHERE pt.balance_type = 'allowance' AND pt.type = 'given'), 0)::int AS points_given,
            coalesce(sum(pt.points) FILTER (WHERE pt.balance_type = 'redeemable' AND pt.type = 'received'), 0)::int AS points_received
          FROM points_transactions pt
          WHERE pt.created_at >= ${from}::date
            AND pt.created_at < (${to}::date + interval '1 day')
            ${pointsWorkspaceFilter}
          GROUP BY pt.workspace_id, pt.created_at::date
        ),
        member_counts AS (
          SELECT wm.workspace_id, count(*) FILTER (WHERE wm.status = 'active')::int AS active_members
          FROM workspace_members wm
          WHERE true ${workspaceFilter}
          GROUP BY wm.workspace_id
        ),
        engaged_members AS (
          SELECT workspace_id, metric_date, count(DISTINCT member_id)::int AS engaged_members
          FROM (
            SELECT workspace_id, metric_date, member_id FROM member_daily_metrics
            WHERE metric_date BETWEEN ${from}::date AND ${to}::date
              AND nods_sent > 0
            UNION
            SELECT workspace_id, metric_date, member_id FROM member_daily_metrics
            WHERE metric_date BETWEEN ${from}::date AND ${to}::date
              AND nods_received > 0
            UNION
            SELECT workspace_id, metric_date, member_id FROM member_daily_metrics
            WHERE metric_date BETWEEN ${from}::date AND ${to}::date
              AND reactions_given > 0
            UNION
            SELECT workspace_id, metric_date, member_id FROM member_daily_metrics
            WHERE metric_date BETWEEN ${from}::date AND ${to}::date
              AND comments_given > 0
            UNION
            SELECT workspace_id, metric_date, member_id FROM member_daily_metrics
            WHERE metric_date BETWEEN ${from}::date AND ${to}::date
              AND votes_given > 0
          ) activity
          GROUP BY workspace_id, metric_date
        )
      INSERT INTO workspace_daily_metrics (
        workspace_id,
        metric_date,
        nods_published,
        unique_givers,
        unique_receivers,
        reactions,
        comments,
        votes,
        points_given,
        points_received,
        active_members,
        engaged_members,
        updated_at
      )
      SELECT
        sw.workspace_id,
        d.metric_date,
        coalesce(na.nods_published, 0),
        coalesce(na.unique_givers, 0),
        coalesce(ra.unique_receivers, 0),
        coalesce(rxa.reactions, 0),
        coalesce(ca.comments, 0),
        coalesce(va.votes, 0),
        coalesce(pa.points_given, 0),
        coalesce(pa.points_received, 0),
        coalesce(mc.active_members, 0),
        coalesce(em.engaged_members, 0),
        now()
      FROM scoped_workspaces sw
      CROSS JOIN dates d
      LEFT JOIN nod_activity na ON na.workspace_id = sw.workspace_id AND na.metric_date = d.metric_date
      LEFT JOIN receiver_activity ra ON ra.workspace_id = sw.workspace_id AND ra.metric_date = d.metric_date
      LEFT JOIN reaction_activity rxa ON rxa.workspace_id = sw.workspace_id AND rxa.metric_date = d.metric_date
      LEFT JOIN comment_activity ca ON ca.workspace_id = sw.workspace_id AND ca.metric_date = d.metric_date
      LEFT JOIN vote_activity va ON va.workspace_id = sw.workspace_id AND va.metric_date = d.metric_date
      LEFT JOIN points_activity pa ON pa.workspace_id = sw.workspace_id AND pa.metric_date = d.metric_date
      LEFT JOIN member_counts mc ON mc.workspace_id = sw.workspace_id
      LEFT JOIN engaged_members em ON em.workspace_id = sw.workspace_id AND em.metric_date = d.metric_date
      ON CONFLICT (workspace_id, metric_date) DO UPDATE SET
        nods_published = excluded.nods_published,
        unique_givers = excluded.unique_givers,
        unique_receivers = excluded.unique_receivers,
        reactions = excluded.reactions,
        comments = excluded.comments,
        votes = excluded.votes,
        points_given = excluded.points_given,
        points_received = excluded.points_received,
        active_members = excluded.active_members,
        engaged_members = excluded.engaged_members,
        updated_at = now()
    `)

    await tx.execute(sql`
      WITH dates AS (
        SELECT generate_series(${from}::date, ${to}::date, interval '1 day')::date AS metric_date
      ),
      groups AS (
        SELECT d.workspace_id, d.id AS department_id
        FROM departments d
        WHERE true ${window.workspaceId ? sql`AND d.workspace_id = ${window.workspaceId}` : sql``}
      ),
      aggregates AS (
        SELECT
          wm.workspace_id,
          wm.department_id,
          mdm.metric_date,
          count(DISTINCT wm.id) FILTER (WHERE wm.status = 'active')::int AS member_count,
          coalesce(sum(mdm.nods_sent), 0)::int AS nods_sent,
          coalesce(sum(mdm.nods_received), 0)::int AS nods_received,
          coalesce(sum(mdm.reactions_given), 0)::int AS reactions,
          coalesce(sum(mdm.comments_given), 0)::int AS comments,
          coalesce(sum(mdm.votes_given), 0)::int AS votes,
          coalesce(sum(mdm.points_given), 0)::int AS points_given,
          coalesce(sum(mdm.points_received), 0)::int AS points_received,
          count(DISTINCT wm.id) FILTER (WHERE
            mdm.nods_sent > 0 OR mdm.nods_received > 0 OR mdm.reactions_given > 0 OR
            mdm.comments_given > 0 OR mdm.votes_given > 0
          )::int AS engaged_members
        FROM member_daily_metrics mdm
        INNER JOIN workspace_members wm ON wm.id = mdm.member_id
        WHERE mdm.metric_date BETWEEN ${from}::date AND ${to}::date
          AND wm.department_id IS NOT NULL
          ${window.workspaceId ? sql`AND wm.workspace_id = ${window.workspaceId}` : sql``}
        GROUP BY wm.workspace_id, wm.department_id, mdm.metric_date
      )
      INSERT INTO department_daily_metrics (
        workspace_id,
        department_id,
        metric_date,
        member_count,
        nods_sent,
        nods_received,
        reactions,
        comments,
        votes,
        points_given,
        points_received,
        engaged_members,
        updated_at
      )
      SELECT
        g.workspace_id,
        g.department_id,
        d.metric_date,
        coalesce(a.member_count, 0),
        coalesce(a.nods_sent, 0),
        coalesce(a.nods_received, 0),
        coalesce(a.reactions, 0),
        coalesce(a.comments, 0),
        coalesce(a.votes, 0),
        coalesce(a.points_given, 0),
        coalesce(a.points_received, 0),
        coalesce(a.engaged_members, 0),
        now()
      FROM groups g
      CROSS JOIN dates d
      LEFT JOIN aggregates a
        ON a.department_id = g.department_id
        AND a.metric_date = d.metric_date
      ON CONFLICT (department_id, metric_date) DO UPDATE SET
        workspace_id = excluded.workspace_id,
        member_count = excluded.member_count,
        nods_sent = excluded.nods_sent,
        nods_received = excluded.nods_received,
        reactions = excluded.reactions,
        comments = excluded.comments,
        votes = excluded.votes,
        points_given = excluded.points_given,
        points_received = excluded.points_received,
        engaged_members = excluded.engaged_members,
        updated_at = now()
    `)

    await tx.execute(sql`
      WITH dates AS (
        SELECT generate_series(${from}::date, ${to}::date, interval '1 day')::date AS metric_date
      ),
      groups AS (
        SELECT ot.workspace_id, ot.id AS team_id
        FROM org_teams ot
        WHERE true ${window.workspaceId ? sql`AND ot.workspace_id = ${window.workspaceId}` : sql``}
      ),
      aggregates AS (
        SELECT
          ot.workspace_id,
          otm.team_id,
          mdm.metric_date,
          count(DISTINCT wm.id) FILTER (WHERE wm.status = 'active')::int AS member_count,
          coalesce(sum(mdm.nods_sent), 0)::int AS nods_sent,
          coalesce(sum(mdm.nods_received), 0)::int AS nods_received,
          coalesce(sum(mdm.reactions_given), 0)::int AS reactions,
          coalesce(sum(mdm.comments_given), 0)::int AS comments,
          coalesce(sum(mdm.votes_given), 0)::int AS votes,
          coalesce(sum(mdm.points_given), 0)::int AS points_given,
          coalesce(sum(mdm.points_received), 0)::int AS points_received,
          count(DISTINCT wm.id) FILTER (WHERE
            mdm.nods_sent > 0 OR mdm.nods_received > 0 OR mdm.reactions_given > 0 OR
            mdm.comments_given > 0 OR mdm.votes_given > 0
          )::int AS engaged_members
        FROM member_daily_metrics mdm
        INNER JOIN workspace_members wm ON wm.id = mdm.member_id
        INNER JOIN org_team_members otm ON otm.member_id = wm.id
        INNER JOIN org_teams ot ON ot.id = otm.team_id
        WHERE mdm.metric_date BETWEEN ${from}::date AND ${to}::date
          ${window.workspaceId ? sql`AND ot.workspace_id = ${window.workspaceId}` : sql``}
        GROUP BY ot.workspace_id, otm.team_id, mdm.metric_date
      )
      INSERT INTO team_daily_metrics (
        workspace_id,
        team_id,
        metric_date,
        member_count,
        nods_sent,
        nods_received,
        reactions,
        comments,
        votes,
        points_given,
        points_received,
        engaged_members,
        updated_at
      )
      SELECT
        g.workspace_id,
        g.team_id,
        d.metric_date,
        coalesce(a.member_count, 0),
        coalesce(a.nods_sent, 0),
        coalesce(a.nods_received, 0),
        coalesce(a.reactions, 0),
        coalesce(a.comments, 0),
        coalesce(a.votes, 0),
        coalesce(a.points_given, 0),
        coalesce(a.points_received, 0),
        coalesce(a.engaged_members, 0),
        now()
      FROM groups g
      CROSS JOIN dates d
      LEFT JOIN aggregates a
        ON a.team_id = g.team_id
        AND a.metric_date = d.metric_date
      ON CONFLICT (team_id, metric_date) DO UPDATE SET
        workspace_id = excluded.workspace_id,
        member_count = excluded.member_count,
        nods_sent = excluded.nods_sent,
        nods_received = excluded.nods_received,
        reactions = excluded.reactions,
        comments = excluded.comments,
        votes = excluded.votes,
        points_given = excluded.points_given,
        points_received = excluded.points_received,
        engaged_members = excluded.engaged_members,
        updated_at = now()
    `)
  })
}

export async function getAnalyticsReadModelRange() {
  const result = await db.execute<{ first_date: string | null }>(sql`
    SELECT min(metric_date)::text AS first_date
    FROM (
      SELECT published_at::date AS metric_date FROM nods WHERE published_at IS NOT NULL
      UNION ALL
      SELECT created_at::date AS metric_date FROM nod_reactions
      UNION ALL
      SELECT created_at::date AS metric_date FROM nod_responses
      UNION ALL
      SELECT created_at::date AS metric_date FROM points_transactions
      UNION ALL
      SELECT created_at::date AS metric_date FROM recognition_votes
    ) source_dates
  `)

  const firstDate = result.rows[0]?.first_date ?? new Date().toISOString().slice(0, 10)
  return { from: firstDate, to: new Date().toISOString().slice(0, 10) }
}
