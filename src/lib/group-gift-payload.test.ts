import { describe, expect, it } from 'vitest'
import { buildGiftPayload, isGiftDraftReady, suggestedGoal, type GiftDraft } from './group-gift-payload'

const SHOP_ID = '7b0c2f3e-1d4a-4c5b-9e8f-0a1b2c3d4e5f'

const draft = (over: Partial<GiftDraft> = {}): GiftDraft => ({
  giftMode: 'collective',
  source: 'shop',
  shopGiftId: null,
  customItems: [],
  goal: '',
  fundingAccountDetails: '',
  ...over,
})

const item = (name: string, price: string) => ({ name, description: '', price, imageUrl: null })

describe('buildGiftPayload', () => {
  it('clears every gift field for no gift and for individual gifts', () => {
    for (const giftMode of ['none', 'individual'] as const) {
      expect(
        buildGiftPayload(draft({ giftMode, shopGiftId: SHOP_ID, goal: '5000', fundingAccountDetails: 'GTB' })),
      ).toEqual({
        giftMode,
        collectiveGiftId: null,
        collectiveGiftTarget: null,
        customGiftItems: null,
        fundingAccountDetails: null,
      })
    }
  })

  it('sends the shop pick and drops own-idea items', () => {
    const payload = buildGiftPayload(
      draft({ shopGiftId: SHOP_ID, customItems: [item('Lunch', '9000')], goal: '25000.4', fundingAccountDetails: '  GTB 0123  ' }),
    )
    expect(payload).toEqual({
      giftMode: 'collective',
      collectiveGiftId: SHOP_ID,
      collectiveGiftTarget: 25000,
      customGiftItems: null,
      fundingAccountDetails: 'GTB 0123',
    })
  })

  it('stores an own idea as a one-item array and drops the shop pick', () => {
    const payload = buildGiftPayload(
      draft({
        source: 'custom',
        shopGiftId: SHOP_ID,
        customItems: [{ name: ' Spa day ', description: ' Her favourite ', price: '40000', imageUrl: 'https://x/y.webp' }],
      }),
    )
    expect(payload.collectiveGiftId).toBeNull()
    expect(payload.customGiftItems).toEqual([
      { name: 'Spa day', description: 'Her favourite', price: 40000, imageUrl: 'https://x/y.webp' },
    ])
    expect(payload.collectiveGiftTarget).toBeNull()
  })

  it('keeps every item of an older multi-item gift and skips blank rows', () => {
    const payload = buildGiftPayload(
      draft({ source: 'custom', customItems: [item('Cake', '8000'), item('', '100'), item('Flowers', '6000')] }),
    )
    expect(payload.customGiftItems?.map((i) => i.name)).toEqual(['Cake', 'Flowers'])
  })
})

describe('suggestedGoal', () => {
  it('uses the shop price, rounded', () => {
    expect(suggestedGoal(draft(), '15000.50')).toBe(15001)
    expect(suggestedGoal(draft(), null)).toBeNull()
  })

  it('totals the own-idea items', () => {
    expect(suggestedGoal(draft({ source: 'custom', customItems: [item('A', '1000'), item('B', '2500')] }), null)).toBe(3500)
    expect(suggestedGoal(draft({ source: 'custom', customItems: [item('A', '')] }), null)).toBeNull()
  })
})

describe('isGiftDraftReady', () => {
  it('needs a pick for a shared gift only', () => {
    expect(isGiftDraftReady(draft({ giftMode: 'none' }))).toBe(true)
    expect(isGiftDraftReady(draft({ giftMode: 'individual' }))).toBe(true)
    expect(isGiftDraftReady(draft())).toBe(false)
    expect(isGiftDraftReady(draft({ shopGiftId: SHOP_ID }))).toBe(true)
    expect(isGiftDraftReady(draft({ source: 'custom', customItems: [item('Lunch', '')] }))).toBe(false)
    expect(isGiftDraftReady(draft({ source: 'custom', customItems: [item('Lunch', '0')] }))).toBe(true)
  })
})
