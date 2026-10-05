/**
 * Decide which `group_nod_contributors` row a newly written card fills, so an
 * invited person who signs shows up once (not as their invited row plus a new
 * one). Candidates, in order of preference:
 *   1. the row id carried by their personal invite link (`?c=`)
 *   2. the signed-in user's own row
 *   3. a row invited under the same email (matched by hash)
 * Any of those that already holds a card means this person has already signed.
 */

export type CandidateRow = { id: string; nodId: string | null }

export type ContributionTarget =
  | { kind: 'update'; rowId: string }
  | { kind: 'insert' }
  | { kind: 'already-contributed' }

export function resolveContributionTarget({
  invitedRow,
  userRow,
  emailRows = [],
}: {
  invitedRow?: CandidateRow | null
  userRow?: CandidateRow | null
  emailRows?: CandidateRow[]
}): ContributionTarget {
  const signed = (r: CandidateRow | null | undefined) => !!r && r.nodId !== null

  if (signed(invitedRow) || signed(userRow) || emailRows.some(signed)) {
    return { kind: 'already-contributed' }
  }

  const pending = invitedRow ?? userRow ?? emailRows[0]
  return pending ? { kind: 'update', rowId: pending.id } : { kind: 'insert' }
}
