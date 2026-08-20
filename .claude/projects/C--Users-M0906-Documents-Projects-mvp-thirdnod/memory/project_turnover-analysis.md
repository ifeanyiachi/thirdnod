---
name: turnover-analysis
description: 6-phase turnover trend analysis feature — departure tracking, engagement scoring, analytics functions, dashboard UI, proactive alerts, predictive intelligence
metadata:
  type: project
---

Turnover Trend Analysis feature correlating recognition behavior with attrition patterns. Spec in `knowledge/turnover.md`.

**Why:** Motivosity-level capability but differentiated — ThirdNod tracks *giving* behavior as a leading indicator, not just receiving.

**How to apply:** 6-phase plan:
1. Schema (member_departures, member_activity_snapshots, engagement columns on workspace_members, modify removeMember to log departures)
2. Engagement scoring engine (weighted composite 0-100, weekly cron, backfill)
3. 8 new server functions in workspace-analytics.functions.ts
4. Dashboard UI (9 components in analytics/turnover/, new Insights section)
5. Notifications & proactive alerts (manager alerts, dashboard banner)
6. Refinement — score calibration, predictions, actionable recommendations

Key files: `src/lib/db/schema/turnover.ts`, `src/lib/services/engagement.ts`, `src/routes/api/cron/engagement-snapshots.ts`

Related: [[incentives-challenges]], [[badges-gamification]], [[nominations-awards]]
