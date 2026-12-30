import { expect, it, vi } from 'vitest'

// Each awaited db query chain resolves to the next queued result, in call order.
const { results, deliverNodEmail, queueWhatsApp } = vi.hoisted(() => ({
  results: [] as unknown[],
  deliverNodEmail: vi.fn(),
  queueWhatsApp: vi.fn(),
}))
vi.mock('./db', () => {
  const chain = (): unknown =>
    new Proxy({}, {
      get: (_target, prop) => {
        if (prop !== 'then') return () => chain()
        const next = results.shift()
        return (resolve: (v: unknown) => void) => resolve(next)
      },
    })
  return { db: { select: chain, update: chain, insert: chain } }
})
vi.mock('./services/email-dispatch', () => ({ deliverNodEmail }))
vi.mock('./services/whatsapp-dispatch', () => ({ queueWhatsApp }))

import { publishNodForPaidOrder } from './nod-publish'

it('finishes only once the email has been handed over', async () => {
  results.push(
    [{ nodId: 'n1', notesInternal: null }], // order
    [{ senderId: 'u1', summary: 'Hi', messageBody: 'Hi' }], // draft
    [{ id: 'n1' }], // publish claim
    [], // copy item
    undefined, // recipient copy update
    [{ recipientName: 'Jane', email: 'jane@example.com', phoneNumber: '+234 803 555 0142', deliveryAddress: null }], // recipient
    [], // contacts
    undefined, // contact insert
  )
  let emailSent!: (ok: boolean) => void
  deliverNodEmail.mockReturnValue(new Promise<boolean>((resolve) => { emailSent = resolve }))
  let done = false
  const publishing = publishNodForPaidOrder('o1').then((r) => { done = true; return r })

  await vi.waitFor(() => expect(deliverNodEmail).toHaveBeenCalled())
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(done).toBe(false)
  emailSent(true)
  await expect(publishing).resolves.toBe(true)
  expect(queueWhatsApp).toHaveBeenCalledWith({ nodId: 'n1' }, { phone: '+234 803 555 0142', senderId: 'u1', paid: true })
})
