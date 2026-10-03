import { describe, expect, it } from 'vitest'
import {
  buildSendRow,
  keywordInMessage,
  lowestPrice,
  matchSuggestionRules,
  pickSendRowGifts,
  type SendRowCandidate,
  type SuggestionRule,
} from './send-row-gifts'

const p = (id: string, price: number, isFeatured = false, currencyCode = 'NGN'): SendRowCandidate => ({
  id,
  price,
  isFeatured,
  currencyCode,
})

const ids = (picks: { product: SendRowCandidate }[]) => picks.map((x) => x.product.id)

describe('pickSendRowGifts', () => {
  it('spreads featured products across low, mid and high prices', () => {
    const picks = pickSendRowGifts([p('a', 100, true), p('b', 200, true), p('c', 300, true), p('d', 400, true), p('e', 500, true)])
    expect(ids(picks)).toEqual(['a', 'c', 'e'])
    expect(picks.every((x) => x.source === 'featured')).toBe(true)
  })

  it('puts featured first and fills the rest with other products', () => {
    const picks = pickSendRowGifts([p('cheap', 10), p('mid', 50), p('pricey', 90), p('star', 70, true)])
    expect(picks).toHaveLength(3)
    expect(picks.find((x) => x.product.id === 'star')?.source).toBe('featured')
    // Two non-featured fill in, spread: lowest and highest.
    expect(ids(picks)).toEqual(['cheap', 'star', 'pricey'])
  })

  it('returns what there is when there are fewer than three', () => {
    expect(ids(pickSendRowGifts([p('a', 5)]))).toEqual(['a'])
    expect(pickSendRowGifts([])).toEqual([])
  })

  it('returns the picks sorted by price', () => {
    const picks = pickSendRowGifts([p('x', 300, true), p('y', 100, true), p('z', 200, true)])
    expect(ids(picks)).toEqual(['y', 'z', 'x'])
  })
})

describe('lowestPrice', () => {
  it('uses the preferred currency when products are priced in it', () => {
    expect(lowestPrice([p('a', 50, false, 'USD'), p('b', 5000), p('c', 20, false, 'USD')], 'USD')).toEqual({
      amount: 20,
      currencyCode: 'USD',
    })
  })

  it('falls back to the most common currency', () => {
    expect(lowestPrice([p('a', 6500), p('b', 9000), p('c', 10, false, 'USD')], 'GBP')).toEqual({
      amount: 6500,
      currencyCode: 'NGN',
    })
    expect(lowestPrice([p('a', 6500)], null)).toEqual({ amount: 6500, currencyCode: 'NGN' })
  })

  it('is null with no products', () => {
    expect(lowestPrice([], 'NGN')).toBeNull()
  })
})

const rule = (over: Partial<SuggestionRule> & { id: string }): SuggestionRule => ({
  name: over.id,
  occasion: null,
  keywords: [],
  startsOn: null,
  endsOn: null,
  priority: 0,
  isActive: true,
  productIds: [],
  ...over,
})

const TODAY = '2026-10-03'

describe('keywordInMessage', () => {
  it('matches whole words only', () => {
    expect(keywordInMessage('Happy bday, Ada!', 'bday')).toBe(true)
    expect(keywordInMessage('Have a great day', 'day')).toBe(true)
    expect(keywordInMessage('Thinking of you today', 'day')).toBe(false)
    expect(keywordInMessage('Birthdays are fun', 'birthday')).toBe(false)
  })

  it('ignores case and matches phrases across spacing', () => {
    expect(keywordInMessage('Here is to ANOTHER   year of you', 'another year')).toBe(true)
    expect(keywordInMessage('another yearly review', 'another year')).toBe(false)
  })

  it('treats curly and straight apostrophes the same', () => {
    expect(keywordInMessage('Happy Valentine’s Day', "valentine's")).toBe(true)
  })

  it('never matches an empty keyword', () => {
    expect(keywordInMessage('anything', '  ')).toBe(false)
  })
})

describe('matchSuggestionRules', () => {
  it('orders keyword, then occasion, then seasonal matches', () => {
    const rules = [
      rule({ id: 'season', startsOn: '2026-10-01', endsOn: '2026-10-31' }),
      rule({ id: 'bday-occasion', occasion: 'birthday' }),
      rule({ id: 'bday-words', keywords: ['birthday'], occasion: 'birthday' }),
    ]
    const m = matchSuggestionRules(rules, { message: 'Happy birthday!', today: TODAY })
    expect(m.map((x) => [x.rule.id, x.reason])).toEqual([
      ['bday-words', 'keyword'],
      ['bday-occasion', 'occasion'],
      ['season', 'seasonal'],
    ])
    expect(m[0].keyword).toBe('birthday')
  })

  it('uses a detected occasion passed in', () => {
    const m = matchSuggestionRules([rule({ id: 'thanks', occasion: 'thank_you' })], {
      message: 'You were great',
      today: TODAY,
      occasion: 'thank_you',
    })
    expect(m.map((x) => x.reason)).toEqual(['occasion'])
  })

  it('respects date windows (inclusive) and the active flag', () => {
    const rules = [
      rule({ id: 'past', startsOn: '2026-02-07', endsOn: '2026-02-14' }),
      rule({ id: 'ends-today', endsOn: TODAY, keywords: ['hi'] }),
      rule({ id: 'starts-tomorrow', startsOn: '2026-10-04', keywords: ['hi'] }),
      rule({ id: 'off', keywords: ['hi'], isActive: false }),
    ]
    expect(matchSuggestionRules(rules, { message: 'hi', today: TODAY }).map((x) => x.rule.id)).toEqual(['ends-today'])
  })

  it('puts higher priority first within a group', () => {
    const rules = [
      rule({ id: 'low', keywords: ['congrats'], priority: 1 }),
      rule({ id: 'high', keywords: ['congrats'], priority: 5 }),
    ]
    expect(matchSuggestionRules(rules, { message: 'congrats!', today: TODAY }).map((x) => x.rule.id)).toEqual([
      'high',
      'low',
    ])
  })

  it('ignores a rule with no keywords, occasion match or window', () => {
    expect(matchSuggestionRules([rule({ id: 'empty' })], { message: 'hello', today: TODAY })).toEqual([])
  })
})

describe('buildSendRow', () => {
  const candidates = [p('rose', 25, true), p('bear', 28, true), p('basket', 45, true), p('mug', 6), p('cake', 12)]

  it('fills from rules in position order, skipping out-of-stock and duplicates', () => {
    const rules = [
      rule({ id: 'a', keywords: ['birthday'], priority: 2, productIds: ['cake', 'gone', 'mug'] }),
      rule({ id: 'b', keywords: ['birthday'], priority: 1, productIds: ['mug', 'bear'] }),
    ]
    const row = buildSendRow(candidates, rules, { message: 'happy birthday', today: TODAY })
    expect(row.map((x) => [x.product.id, x.source])).toEqual([
      ['cake', 'rule:a'],
      ['mug', 'rule:a'],
      ['bear', 'rule:b'],
    ])
  })

  it('fills the rest with featured gifts', () => {
    const rules = [rule({ id: 'a', keywords: ['birthday'], productIds: ['mug'] })]
    const row = buildSendRow(candidates, rules, { message: 'happy birthday', today: TODAY })
    expect(row[0]).toMatchObject({ product: { id: 'mug' }, source: 'rule:a' })
    expect(row.slice(1).map((x) => x.source)).toEqual(['featured', 'featured'])
    expect(row.slice(1).map((x) => x.product.id)).toEqual(['rose', 'basket'])
  })

  it('falls back entirely when nothing matches', () => {
    const rules = [rule({ id: 'a', keywords: ['birthday'], productIds: ['mug'] })]
    const row = buildSendRow(candidates, rules, { message: 'thank you', today: TODAY })
    expect(row.map((x) => x.source)).toEqual(['featured', 'featured', 'featured'])
  })

  it('puts AI picks after keyword and occasion rules but before seasonal ones', () => {
    const rules = [
      rule({ id: 'season', startsOn: '2026-10-01', productIds: ['basket'] }),
      rule({ id: 'thanks', occasion: 'thank_you', productIds: ['mug'] }),
    ]
    const row = buildSendRow(candidates, rules, {
      message: 'You were great',
      today: TODAY,
      occasion: 'thank_you',
      aiProductIds: ['cake'],
    })
    expect(row.map((x) => [x.product.id, x.source])).toEqual([
      ['mug', 'rule:thanks'],
      ['cake', 'ai'],
      ['basket', 'rule:season'],
    ])
  })

  it('skips AI picks that are unknown or already shown', () => {
    const rules = [rule({ id: 'a', keywords: ['birthday'], productIds: ['mug'] })]
    const row = buildSendRow(candidates, rules, {
      message: 'happy birthday',
      today: TODAY,
      aiProductIds: ['made-up', 'mug', 'cake'],
    })
    expect(row.map((x) => [x.product.id, x.source])).toEqual([
      ['mug', 'rule:a'],
      ['cake', 'ai'],
      ['rose', 'featured'],
    ])
  })
})
