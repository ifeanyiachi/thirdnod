import 'dotenv/config'
import { randomBytes, scrypt as scryptCb } from 'node:crypto'
import { promisify } from 'node:util'
import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { eq, count } from 'drizzle-orm'
import { users, accounts } from './schema/users'
import { workspaces, workspaceMembers } from './schema/workspaces'

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: string,
  keylen: number,
  options: import('node:crypto').ScryptOptions,
) => Promise<Buffer>

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex')
  const key = await scrypt(password.normalize('NFKC'), salt, 64, {
    N: 16384,
    r: 16,
    p: 1,
    maxmem: 128 * 16384 * 16 * 2,
  })
  return `${salt}:${key.toString('hex')}`
}

const DEPARTMENTS = [
  'Engineering',
  'Product',
  'Design',
  'Marketing',
  'Sales',
  'Customer Success',
  'Finance',
  'HR',
  'Operations',
  'Legal',
]

const JOB_TITLES: Record<string, string[]> = {
  Engineering: ['Software Engineer', 'Senior Engineer', 'Staff Engineer', 'Engineering Manager', 'QA Engineer', 'DevOps Engineer'],
  Product: ['Product Manager', 'Senior PM', 'Product Analyst', 'Product Designer'],
  Design: ['UI Designer', 'UX Researcher', 'Design Lead', 'Brand Designer'],
  Marketing: ['Marketing Manager', 'Content Strategist', 'Growth Lead', 'SEO Specialist', 'Social Media Manager'],
  Sales: ['Account Executive', 'Sales Manager', 'BDR', 'Sales Director', 'Solutions Engineer'],
  'Customer Success': ['CS Manager', 'Support Lead', 'Onboarding Specialist', 'CS Director'],
  Finance: ['Financial Analyst', 'Controller', 'Accountant', 'Finance Manager'],
  HR: ['HR Manager', 'Recruiter', 'People Ops Lead', 'L&D Specialist'],
  Operations: ['Ops Manager', 'Program Manager', 'Business Analyst', 'Project Coordinator'],
  Legal: ['Legal Counsel', 'Compliance Officer', 'Contracts Manager'],
}

const FIRST_NAMES = [
  'Adaeze', 'Babajide', 'Chiamaka', 'Damilola', 'Emeka', 'Funmilayo',
  'Gbenga', 'Halima', 'Ibrahim', 'Jumoke', 'Kelechi', 'Lola',
  'Musa', 'Ngozi', 'Obinna', 'Patience', 'Rasheed', 'Sade',
  'Tunde', 'Uche', 'Victor', 'Wunmi', 'Yetunde', 'Zainab',
  'Aisha', 'Bola', 'Chidi', 'Deborah', 'Efe', 'Folake',
  'Grace', 'Hassan', 'Ifeoma', 'John', 'Kunle', 'Linda',
  'Michael', 'Nkechi', 'Olumide', 'Priscilla', 'Quadri', 'Ruth',
  'Samuel', 'Toyin', 'Uzoma', 'Vivian', 'Wale', 'Xander',
  'Yusuf', 'Zara', 'Amara', 'Blessing', 'Chisom', 'Daniel',
  'Esther', 'Femi',
]

const LAST_NAMES = [
  'Okafor', 'Adeyemi', 'Nwosu', 'Balogun', 'Eze', 'Ogundimu',
  'Abubakar', 'Adebayo', 'Obi', 'Olawale', 'Chukwu', 'Bankole',
  'Musa', 'Igwe', 'Afolabi', 'Okeke', 'Hassan', 'Taiwo',
  'Oni', 'Nnamdi', 'Adeleke', 'Chima', 'Oladipo', 'Ibrahim',
  'Okoro', 'Adeniran', 'Anyanwu', 'Bakare', 'Dike', 'Ehigiator',
  'Fashola', 'Gbadamosi', 'Idris', 'Johnson', 'Kalu', 'Lawal',
  'Mohammed', 'Nwachukwu', 'Okonkwo', 'Peters', 'Quadri', 'Raji',
  'Salami', 'Thomas', 'Udeh', 'Vincent', 'Williams', 'Yakubu',
  'Zubairu', 'Adekunle', 'Bassey', 'Chijioke', 'Dada', 'Ekeh',
  'Francis', 'George',
]

function randomDate(startYear: number, endYear: number): string {
  const year = startYear + Math.floor(Math.random() * (endYear - startYear))
  const month = 1 + Math.floor(Math.random() * 12)
  const day = 1 + Math.floor(Math.random() * 28)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

async function seedMembers() {
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error('DATABASE_URL is required')
    process.exit(1)
  }

  const sql = neon(url)
  const db = drizzle({ client: sql })

  // Find the workspace
  const allWorkspaces = await db.select().from(workspaces)
  if (allWorkspaces.length === 0) {
    console.error('No workspaces found. Create a workspace first.')
    process.exit(1)
  }

  const workspace = allWorkspaces[0]
  console.log(`Using workspace: ${workspace.name} (${workspace.slug})`)

  // Check existing member count
  const [memberCount] = await db
    .select({ value: count() })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, workspace.id))
  console.log(`Existing members: ${memberCount.value}`)

  // Hash the password once
  console.log('Hashing password...')
  const hashedPassword = await hashPassword('password')
  console.log('Password hashed.')

  const TOTAL = 56
  let created = 0

  for (let i = 0; i < TOTAL; i++) {
    const firstName = FIRST_NAMES[i % FIRST_NAMES.length]
    const lastName = LAST_NAMES[i % LAST_NAMES.length]
    const name = `${firstName} ${lastName}`
    const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}${i > 0 ? i : ''}@yopmail.com`
    const dept = DEPARTMENTS[i % DEPARTMENTS.length]
    const titles = JOB_TITLES[dept]
    const jobTitle = titles[i % titles.length]
    const dob = randomDate(1980, 2000)
    const startDate = randomDate(2020, 2025)

    try {
      // Insert user
      const [user] = await db
        .insert(users)
        .values({
          email,
          name,
          displayName: firstName,
          emailVerified: true,
          status: 'active',
        })
        .onConflictDoNothing()
        .returning({ id: users.id })

      if (!user) {
        console.log(`  Skipped ${email} (already exists)`)
        continue
      }

      // Insert account (credential provider)
      await db.insert(accounts).values({
        userId: user.id,
        accountId: user.id,
        providerId: 'credential',
        password: hashedPassword,
      })

      // Insert workspace member
      const role = i < 2 ? 'manager' : 'member'
      await db.insert(workspaceMembers).values({
        workspaceId: workspace.id,
        userId: user.id,
        role: role as 'member' | 'manager',
        jobTitle,
        department: dept,
        dateOfBirth: dob,
        employmentStartDate: startDate,
        status: 'active',
        pointsAllowanceRemaining: workspace.monthlyPointsAllowance ?? 0,
        pointsRedeemableBalance: Math.floor(Math.random() * 500),
        pointsEarnedLifetime: Math.floor(Math.random() * 2000),
      })

      created++
      if (created % 10 === 0) console.log(`  Created ${created}/${TOTAL}...`)
    } catch (err) {
      console.error(`  Error creating ${email}:`, (err as Error).message)
    }
  }

  console.log(`\nDone! Created ${created} new members in workspace "${workspace.name}".`)

  // Final count
  const [finalCount] = await db
    .select({ value: count() })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, workspace.id))
  console.log(`Total members now: ${finalCount.value}`)
}

seedMembers().catch(console.error)
