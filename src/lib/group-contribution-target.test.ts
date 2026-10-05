import { describe, expect, it } from 'vitest'
import { resolveContributionTarget } from './group-contribution-target'

const pending = (id: string) => ({ id, nodId: null })
const signed = (id: string) => ({ id, nodId: `nod-${id}` })

describe('resolveContributionTarget', () => {
  it('inserts a new row when nobody matches', () => {
    expect(resolveContributionTarget({})).toEqual({ kind: 'insert' })
  })

  it('fills the invited row from the ?c= link instead of inserting (B1)', () => {
    expect(resolveContributionTarget({ invitedRow: pending('inv') })).toEqual({ kind: 'update', rowId: 'inv' })
  })

  it('prefers the invite-link row over the user row and email rows', () => {
    expect(
      resolveContributionTarget({ invitedRow: pending('inv'), userRow: pending('usr'), emailRows: [pending('eml')] }),
    ).toEqual({ kind: 'update', rowId: 'inv' })
  })

  it('falls back to the signed-in user row, then an email-matched invited row', () => {
    expect(resolveContributionTarget({ userRow: pending('usr'), emailRows: [pending('eml')] })).toEqual({
      kind: 'update',
      rowId: 'usr',
    })
    expect(resolveContributionTarget({ emailRows: [pending('eml')] })).toEqual({ kind: 'update', rowId: 'eml' })
  })

  it('reports already-contributed when any matching row holds a card', () => {
    expect(resolveContributionTarget({ invitedRow: signed('inv') })).toEqual({ kind: 'already-contributed' })
    expect(resolveContributionTarget({ userRow: signed('usr') })).toEqual({ kind: 'already-contributed' })
    expect(resolveContributionTarget({ invitedRow: pending('inv'), emailRows: [signed('eml')] })).toEqual({
      kind: 'already-contributed',
    })
  })
})
