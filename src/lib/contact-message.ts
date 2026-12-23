import { z } from 'zod/v4'

export const CONTACT_EMAILS = {
  enquiries: 'hello@thirdnod.com',
  abuse: 'abuse@thirdnod.com',
  partnerships: 'partner@thirdnod.com',
} as const

/** Each topic, with the hint shown in the empty message box. */
export const CONTACT_TOPICS = {
  'A nod didn’t arrive': 'Who was it for, and when did you send it?',
  'Gift or delivery': 'What did you order, and who is it going to?',
  'Wallet and payments': 'What happened, and roughly when?',
  'Group card': 'Which card is it, and what do you need?',
  'Account and sign-in': 'What happens when you try to log in?',
  'Something else': 'Tell us what’s on your mind.',
} as const

export type ContactTopic = keyof typeof CONTACT_TOPICS
export const CONTACT_TOPIC_NAMES = Object.keys(CONTACT_TOPICS) as [ContactTopic, ...ContactTopic[]]

export const contactMessageSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(120),
  email: z.string().trim().max(255).pipe(z.email('Enter a valid email address')),
  topic: z.enum(CONTACT_TOPIC_NAMES),
  message: z.string().trim().min(1, 'Write a message').max(5000),
})

export type ContactMessage = z.infer<typeof contactMessageSchema>
