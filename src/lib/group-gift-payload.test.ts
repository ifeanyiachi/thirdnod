import { describe, expect, it } from 'vitest'
import { buildGiftBoxPayload, giftBoxFromGroup, giftLabel, type GiftBoxItem } from './group-gift-payload'

const SHOP_ID = '7b0c2f3e-1d4a-4c5b-9e8f-0a1b2c3d4e5f'

describe('buildGiftBoxPayload', () => {
  const basket: GiftBoxItem = { key: 'a', productId: SHOP_ID, name: 'Basket', note: '', price: 45000, imageUrl: 'https://x.co/b.webp' }
  const spa: GiftBoxItem = { key: 'b', name: 'A spa day', note: 'Her favourite', price: 30000, imageUrl: null }
  const box = (items: GiftBoxItem[], goal: string | null = null) => ({ items, goal, fundingAccountDetails: '' })

  it('stores one shop product as the collective gift, with its price as the goal', () => {
    expect(buildGiftBoxPayload('collective', box([basket]))).toMatchObject({
      collectiveGiftId: SHOP_ID,
      collectiveGiftTarget: 45000,
      customGiftItems: null,
    })
  })

  it('stores a mix as items, keeping which came from the shop', () => {
    expect(buildGiftBoxPayload('collective', box([basket, spa]))).toMatchObject({
      collectiveGiftId: null,
      collectiveGiftTarget: 75000,
      customGiftItems: [
        { name: 'Basket', price: 45000, imageUrl: 'https://x.co/b.webp', productId: SHOP_ID },
        { name: 'A spa day', description: 'Her favourite', price: 30000 },
      ],
    })
  })

  it('uses the organizer’s own goal, and none when they clear it', () => {
    expect(buildGiftBoxPayload('collective', box([spa], '50000')).collectiveGiftTarget).toBe(50000)
    expect(buildGiftBoxPayload('collective', box([spa], '')).collectiveGiftTarget).toBeNull()
  })

  it('drops the box when people aren’t chipping in', () => {
    expect(buildGiftBoxPayload('none', box([basket, spa]))).toMatchObject({ giftMode: 'none', collectiveGiftId: null, customGiftItems: null })
  })
})

describe('giftLabel', () => {
  it('names the first gift and counts the rest', () => {
    expect(giftLabel([])).toBeNull()
    expect(giftLabel([{ name: 'Basket' }])).toBe('Basket')
    expect(giftLabel([{ name: 'Basket' }, { name: 'Spa' }, { name: 'Mug' }])).toBe('Basket + 2 more')
  })
})

describe('giftBoxFromGroup', () => {
  const none = { collectiveGiftId: null, collectiveGiftTarget: null, customGiftItems: null, fundingAccountDetails: null }

  it('reads back what was saved, unchanged', () => {
    const saved = {
      collectiveGiftId: null,
      collectiveGiftTarget: 14000,
      customGiftItems: [
        { name: 'Cake', price: 8000 },
        { name: 'Flowers', description: 'Roses', price: 6000, productId: SHOP_ID },
      ],
      fundingAccountDetails: 'GTB 0123',
    }
    expect(buildGiftBoxPayload('collective', giftBoxFromGroup(saved, null))).toEqual({ giftMode: 'collective', ...saved })

    const shop = { ...none, collectiveGiftId: SHOP_ID, collectiveGiftTarget: 20000 }
    const box = giftBoxFromGroup(shop, { name: 'Basket', imageUrl: null, price: '45000.00' })
    expect(box.goal).toBe('20000')
    expect(buildGiftBoxPayload('collective', box)).toEqual({ giftMode: 'collective', ...shop })
  })

  it('keeps following the total only when the goal matched it', () => {
    const items = [{ name: 'Cake', price: 8000 }]
    expect(giftBoxFromGroup({ ...none, customGiftItems: items, collectiveGiftTarget: 8000 }, null).goal).toBeNull()
    expect(giftBoxFromGroup({ ...none, customGiftItems: items }, null).goal).toBe('')
    expect(giftBoxFromGroup(none, null)).toEqual({ items: [], goal: null, fundingAccountDetails: '' })
  })
})
