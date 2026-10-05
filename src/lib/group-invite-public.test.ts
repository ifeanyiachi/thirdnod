import { describe, expect, it } from 'vitest'
import {
  ANONYMOUS_LABEL,
  SAVED_SEAT_LABEL,
  firstName,
  publicSignerNames,
  signedLine,
  toPublicSeats,
  type RosterRow,
} from './group-invite-public'

const row = (over: Partial<RosterRow> = {}): RosterRow => ({
  contributorName: 'Chioma Eze',
  photoUrl: null,
  nodId: null,
  userId: null,
  isAnonymous: false,
  ...over,
})

describe('firstName', () => {
  it('returns the first word of a name', () => {
    expect(firstName('  Chioma   Eze ')).toBe('Chioma')
    expect(firstName('Kemi')).toBe('Kemi')
  })
})

describe('toPublicSeats (B10)', () => {
  it('shows first names only for people who signed', () => {
    const [seat] = toPublicSeats([row({ nodId: 'n1', photoUrl: 'p.jpg' })], 'org')
    expect(seat).toMatchObject({ name: 'Chioma', filled: true, photoUrl: 'p.jpg' })
  })

  it('never names invited people who have not signed', () => {
    const [seat] = toPublicSeats([row({ contributorName: 'Bayo Adeyemi', photoUrl: 'x.jpg' })], 'org')
    expect(seat).toMatchObject({ name: SAVED_SEAT_LABEL, filled: false, photoUrl: null })
  })

  it('hides anonymous signers', () => {
    const [seat] = toPublicSeats([row({ nodId: 'n1', isAnonymous: true, photoUrl: 'p.jpg', userId: 'org' })], 'org')
    expect(seat).toMatchObject({ name: ANONYMOUS_LABEL, photoUrl: null, isOrganizer: false })
  })

  it("keeps the organizer's first name on their own empty seat", () => {
    const [seat] = toPublicSeats([row({ contributorName: 'Tunde Bello', userId: 'org' })], 'org')
    expect(seat).toMatchObject({ name: 'Tunde', filled: false, isOrganizer: true })
  })

  it('never includes contact fields', () => {
    const seats = toPublicSeats([row({ nodId: 'n1' })], 'org')
    expect(Object.keys(seats[0]!).sort()).toEqual(['filled', 'id', 'isOrganizer', 'name', 'photoUrl'])
  })
})

describe('publicSignerNames', () => {
  it('lists first names of open signers only, capped', () => {
    const rows = [
      row({ contributorName: 'Tunde Bello', nodId: 'a' }),
      row({ contributorName: 'Secret Person', nodId: 'b', isAnonymous: true }),
      row({ contributorName: 'Bayo Invited' }),
      row({ contributorName: 'Kemi Ade', nodId: 'c' }),
      row({ contributorName: 'Sade Oni', nodId: 'd' }),
      row({ contributorName: 'Femi Ola', nodId: 'e' }),
    ]
    expect(publicSignerNames(rows)).toEqual(['Tunde', 'Kemi', 'Sade'])
  })
})

describe('signedLine', () => {
  it('names up to the shown signers and counts the rest (Phase 5 landing)', () => {
    expect(signedLine([], 0)).toBeNull()
    expect(signedLine(['Tunde'], 1)).toBe('Tunde signed')
    expect(signedLine(['Tunde', 'Chioma'], 2)).toBe('Tunde and Chioma signed')
    expect(signedLine(['Tunde', 'Chioma', 'Bayo'], 3)).toBe('Tunde, Chioma and Bayo signed')
    expect(signedLine(['Tunde', 'Chioma'], 5)).toBe('Tunde, Chioma and 3 others signed')
    expect(signedLine(['Tunde'], 2)).toBe('Tunde and 1 other signed')
  })
  it('falls back to a count when everyone signed anonymously', () => {
    expect(signedLine([], 2)).toBe('2 people have signed')
  })
})
