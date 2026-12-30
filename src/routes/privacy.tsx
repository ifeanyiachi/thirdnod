import { createFileRoute } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { PublicNav } from '@/components/layout/public-nav'
import { LandingFooter } from '@/components/landing/footer'

// Draft for legal review before launch.
const LAST_UPDATED = '5 October 2026'
const CONTACT_EMAIL = 'privacy@thirdnod.com'

export const Route = createFileRoute('/privacy')({
  head: () => ({
    meta: [
      { title: 'Privacy policy · Thirdnod' },
      { name: 'description', content: 'What Thirdnod collects, why, who we share it with, and the choices you have.' },
    ],
  }),
  component: PrivacyPage,
})

const SECTIONS = [
  { id: 'who-we-are', title: 'Who we are' },
  { id: 'short-version', title: 'The short version' },
  { id: 'what-we-collect', title: 'What we collect from everyone' },
  { id: 'personal-use', title: 'Using Thirdnod on your own' },
  { id: 'workspace-use', title: 'Using Thirdnod through your workplace' },
  { id: 'how-we-use', title: 'How we use it, and why we may' },
  { id: 'sharing', title: 'Who we share it with' },
  { id: 'retention', title: 'How long we keep it' },
  { id: 'your-rights', title: 'Your rights and choices' },
  { id: 'security', title: 'Keeping it safe' },
  { id: 'children', title: 'Children' },
  { id: 'changes', title: 'Changes to this policy' },
  { id: 'contact', title: 'Contact us' },
] as const

function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background">
      <PublicNav />
      <main className="mx-auto max-w-[760px] px-4 py-12 sm:px-6 md:py-16">
        <header className="space-y-3">
          <h1 className="text-display text-foreground md:text-display">Privacy policy</h1>
          <p className="text-body text-muted-foreground">Last updated {LAST_UPDATED}</p>
          <p className="text-body-lg leading-relaxed text-foreground">
            Thirdnod lets you tell someone they crossed your mind: a few words, a voice note, maybe a gift. People
            use it on their own, and teams use it at work through a workspace. This policy covers both. Where the
            two differ, we say so.
          </p>
        </header>

        <nav aria-label="On this page" className="mt-10 rounded-2xl border border-border bg-white p-5">
          <h2 className="text-eyebrow uppercase text-muted-foreground">On this page</h2>
          <ol className="mt-3 grid gap-x-6 gap-y-1.5 text-body sm:grid-cols-2">
            {SECTIONS.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="text-brand-strong hover:underline">
                  {i + 1}. {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-12 space-y-12">
          <Section id="who-we-are">
            <P>
              Thirdnod is run by Thirdnod Limited, a company registered in Nigeria and based in Lagos. In this
              policy, &ldquo;Thirdnod&rdquo;, &ldquo;we&rdquo; and
              &ldquo;us&rdquo; mean that company.
            </P>
            <P>
              When you use Thirdnod on your own, we decide how your personal data is used, so we are its
              controller. When your employer or organisation gives you access through a workspace, the organisation
              is the controller of the workspace data and we process it on its behalf (see{' '}
              <A href="#workspace-use">section 5</A>).
            </P>
            <P>
              We follow the Nigeria Data Protection Act 2023, and other data protection laws where they apply to
              you. For anything about your personal data, write to {CONTACT_EMAIL}.
            </P>
          </Section>

          <Section id="short-version">
            <List>
              <li>We collect what you give us to send nods, buy gifts and run your account, plus basic device and usage data.</li>
              <li>A nod is private to you and the person you send it to, unless you choose to show it publicly.</li>
              <li>We don&rsquo;t sell your personal data, and we don&rsquo;t show third-party ads.</li>
              <li>Card details go straight to our payment providers. We never see or store them.</li>
              <li>At work, your organisation decides what the workspace collects and who can see it.</li>
              <li>You can see, correct, download or delete your data. Write to {CONTACT_EMAIL}.</li>
            </List>
          </Section>

          <Section id="what-we-collect">
            <H3>Your account</H3>
            <P>
              Your name, email address and password (stored only as a secure hash), or your Google account details
              if you sign in with Google. If you add them: a username, profile photo, country, WhatsApp number and
              shipping address. When you sign in with a code, we email you a one-time code.
            </P>

            <H3>The nods you write</H3>
            <P>
              Your message, any voice note you record, the theme you pick, and drafts while you write. If you start
              writing before you have an account, your draft is kept on your device until you sign in.
            </P>

            <H3>The people you send nods to</H3>
            <P>
              To deliver a nod, we need the recipient&rsquo;s name and at least one way to reach them: an email
              address, a WhatsApp number or, for a printed copy or a gift, a postal address and phone number. We
              save the people you send to as your contacts so you can reach them again. Only give us details of
              people you know and believe would be happy to hear from you. We use them only to deliver your nod and
              anything that comes with it. When we send a nod on WhatsApp, we record whether it was delivered, read
              and opened, and may show this to the person who sent it.
            </P>

            <H3>Gifts, orders and payments</H3>
            <P>
              What you buy, delivery details, order and delivery status, store credit and gift card balances. Card
              and bank details are entered on our payment providers&rsquo; pages (Bachs or Paystack). We receive
              only the payment result and a reference, never your full card number.
            </P>

            <H3>Writing help and gift suggestions</H3>
            <P>
              If you use &ldquo;Help me write&rdquo;, or when we suggest gifts that suit your message, the text of
              your nod and the recipient&rsquo;s name are sent to an AI model provider to produce the
              suggestion. We don&rsquo;t send your email address or contact details, and the text isn&rsquo;t
              used to train AI models or kept by the provider. Your organisation can turn AI gift suggestions off for its workspace.
            </P>

            <H3>Device and usage data</H3>
            <P>
              When you use Thirdnod we record your IP address, browser and device type, the pages and features you
              use, searches in the gift shop, and the times of these events. We use your IP address to work out
              your country, so we can show prices in your currency and gifts that can reach you.
            </P>

            <H3>Cookies and similar storage</H3>
            <P>
              We use a small number of essential cookies to keep you signed in and secure your session. We also
              keep a few things in your browser&rsquo;s storage, such as an unsent draft and your country. We
              don&rsquo;t use advertising cookies. We use a third-party analytics tool, which may set cookies, to
              understand how Thirdnod is used and improve it.
            </P>
          </Section>

          <Section id="personal-use">
            <P>On top of section 3, using Thirdnod on your own involves the following.</P>

            <H3>Your public profile</H3>
            <P>
              You choose what appears at your public profile address: the profile itself, nods you have received or
              sent, your wins, your wishlist, and a &ldquo;Send me a nod&rdquo; button. Each one has its own switch
              under Settings &rsaquo; Privacy, and you can change them at any time.
            </P>

            <H3>The public wall</H3>
            <P>
              A nod appears on the public wall only if its sender chooses to show it there. Nods on the wall may be reviewed by our moderation team.
            </P>

            <H3>Group nods</H3>
            <P>
              When you start a group nod, people you invite can sign it and contribute to a group gift. Their name,
              message and contribution can be seen by everyone in the group: the organiser, the recipient and the
              other contributors. A contributor&rsquo;s email address is stored in a protected
              (hashed) form, so we can recognise a returning contributor without keeping the address in the group.
            </P>

            <H3>If someone sends you a nod</H3>
            <P>
              The sender gave us your name and contact details so we could deliver it. You can read the nod without
              an account. If you would rather not receive nods from Thirdnod, or want your details removed, write to{' '}
              {CONTACT_EMAIL} and we will delete them and stop further messages to that address.
            </P>
          </Section>

          <Section id="workspace-use">
            <H3>Who is responsible</H3>
            <P>
              A workspace is set up by an organisation, usually an employer, for its people. The organisation is
              the controller of workspace data. It decides what is collected and who can see it, and we act on its
              instructions under our agreement with it. For questions about how your organisation uses this data,
              or to exercise your rights over it, contact your workspace administrator first. We will help them
              respond.
            </P>

            <H3>What a workspace holds about you</H3>
            <P>As well as your account (section 3), a workspace can hold:</P>
            <List>
              <li>your job title, department, teams, manager or team lead, and work phone number;</li>
              <li>your start date and, unless you opt out, your date of birth, to celebrate birthdays and work anniversaries;</li>
              <li>a delivery address for gifts your organisation sends you;</li>
              <li>recognition you give and receive: nods, reactions, comments, votes, nominations, awards, badges, challenges and points;</li>
              <li>points allowances, balances and spot bonuses, and what you redeem them for;</li>
              <li>if you leave the organisation, your leaving date, role, department and length of service.</li>
            </List>

            <H3>What administrators, managers and workspace officers can see</H3>
            <P>
              Depending on how your organisation sets up the workspace, administrators, managers and workspace
              officers can see:
            </P>
            <List>
              <li>
                activity summaries for you and your team, such as how many nods you sent and received each week,
                points given and received, and current streaks;
              </li>
              <li>
                an engagement score made from that activity, and a flag when activity drops noticeably compared
                with before;
              </li>
              <li>team comparisons and leaderboards, if the workspace turns them on;</li>
              <li>trends in recognition among people who have left, to understand staff turnover.</li>
            </List>
            <P>
              These measures count activity on Thirdnod only. They aren&rsquo;t a judgement of your work, and
              Thirdnod doesn&rsquo;t make decisions about your employment. Your organisation should tell you how it
              uses them.
            </P>

            <H3>Your choices inside a workspace</H3>
            <List>
              <li>You can opt out of birthday celebrations in your workspace profile.</li>
              <li>You choose whether to get WhatsApp messages from the workspace.</li>
              <li>A nod you send inside a workspace can be seen by the people your organisation allows, such as the workspace wall.</li>
            </List>

            <H3>When you leave a workspace</H3>
            <P>
              If you leave a workspace or your organisation removes you, your personal Thirdnod account carries on.
              The workspace keeps the records your organisation needs, under its own retention rules. When an
              organisation closes its workspace, we delete or anonymise the workspace data within 60 days,
              unless the law requires us to keep it longer.
            </P>
          </Section>

          <Section id="how-we-use">
            <P>Data protection law requires a lawful basis for each use. Ours are:</P>
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[520px] text-left text-body">
                <thead className="bg-muted/40 text-eyebrow uppercase text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">What we do</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Lawful basis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {[
                    ['Run your account, deliver your nods, and fulfil and deliver orders', 'Performing our contract with you'],
                    ['Take payments and keep financial records', 'Contract, and our legal obligations'],
                    ['Writing help and gift suggestions', 'Your request when you use the feature, and our legitimate interest in useful suggestions'],
                    ['Keep Thirdnod secure, prevent fraud and spam, and moderate public content', 'Our legitimate interests, and legal obligations'],
                    ['Understand how Thirdnod is used and improve it', 'Our legitimate interests'],
                    ['Service emails, such as sign-in codes, receipts and delivery updates', 'Contract'],
                    ['Marketing emails, if we send them', 'Your consent, which you can withdraw at any time'],
                    ['Workspace features', 'Your organisation’s basis as controller; we process on its instructions'],
                  ].map(([what, basis]) => (
                    <tr key={what}>
                      <td className="px-4 py-3 align-top text-foreground">{what}</td>
                      <td className="px-4 py-3 align-top text-muted-foreground">{basis}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section id="sharing">
            <P>
              We don&rsquo;t sell personal data. We share it only with the people you send nods to, with your
              organisation for workspace data, and with the service providers below, who may use it only to
              provide their service to us:
            </P>
            <List>
              <li><strong>Hosting and databases:</strong> Vercel (application hosting) and Neon (database).</li>
              <li><strong>File storage:</strong> Cloudflare R2, for voice notes, photos and images.</li>
              <li><strong>Email:</strong> third-party email services, for sign-in codes, nods and receipts.</li>
              <li><strong>WhatsApp messages:</strong> WasenderAPI and WhatsApp, which receive the recipient&rsquo;s number, the names of the sender and recipient, the first lines of the nod, its link and, if the sender asks us to send it, the password of its gift.</li>
              <li><strong>Payments:</strong> Bachs and Paystack.</li>
              <li><strong>AI features:</strong> OpenRouter.</li>
              <li><strong>Analytics:</strong> a third-party analytics tool, to understand how Thirdnod is used.</li>
              <li><strong>Gift fulfilment and delivery:</strong> vendors and couriers, who receive the recipient&rsquo;s name, address and phone number.</li>
              <li><strong>Sign-in:</strong> Google, if you choose to sign in with Google.</li>
            </List>
            <P>
              We may also disclose data when the law requires it, to protect people&rsquo;s safety or our rights,
              or as part of a merger or sale of the business, in which case this policy continues to apply.
            </P>
          </Section>

          <Section id="retention">
            <List>
              <li>Account data: while your account is open. When you delete your account we delete or anonymise it within 60 days.</li>
              <li>Nods: until you or the recipient deletes them, or your account is deleted. A copy the recipient has already received stays with them.</li>
              <li>Orders and payment records: kept for audit and accounting purposes, including after an account is deleted.</li>
              <li>Device, usage and security logs: up to 60 days.</li>
              <li>Unsent drafts kept on your device: until you send or clear them.</li>
              <li>Workspace data: as your organisation sets it, and as described in section 5.</li>
            </List>
          </Section>

          <Section id="your-rights">
            <P>You have the right to:</P>
            <List>
              <li>get a copy of your personal data, and have it in a portable format;</li>
              <li>correct data that is wrong or incomplete;</li>
              <li>have your data deleted. You can delete your account under Settings &rsaquo; Account;</li>
              <li>object to, or ask us to restrict, how we use your data;</li>
              <li>withdraw consent at any time, where we rely on consent;</li>
              <li>not be subject to a decision based only on automated processing that significantly affects you.</li>
            </List>
            <P>
              Write to {CONTACT_EMAIL}. We reply within 14 days and may need to confirm your identity first. For
              workspace data, we will pass your request to your organisation and help it respond. If you&rsquo;re
              unhappy with how we handle your data, you can complain to the Nigeria Data Protection Commission
              (ndpc.gov.ng) or the data protection authority where you live.
            </P>
          </Section>

          <Section id="security">
            <P>
              Data is encrypted in transit, and sensitive values such as provider keys are encrypted at rest.
              Passwords are stored only as secure hashes. Access to personal data is limited to staff who need it
              for their role. No system is perfectly secure. If a breach puts your rights at risk, we will tell you
              and the regulator as the law requires.
            </P>
          </Section>

          <Section id="children">
            <P>
              Thirdnod isn&rsquo;t meant for children under 13, and we don&rsquo;t knowingly collect their data.
              If you believe a child has given us personal data, write to {CONTACT_EMAIL} and we will delete it.
            </P>
          </Section>

          <Section id="changes">
            <P>
              If we change this policy, we will update the date at the top. If a change materially affects you, we
              will tell you by email or in the app before it takes effect.
            </P>
          </Section>

          <Section id="contact">
            <P>
              Questions or requests: {CONTACT_EMAIL}, or by post to Thirdnod Limited, Lagos, Nigeria.
            </P>
          </Section>
        </div>
      </main>
      <LandingFooter />
    </div>
  )
}

function Section({ id, children }: { id: string; children: ReactNode }) {
  const n = SECTIONS.findIndex((s) => s.id === id) + 1
  const title = SECTIONS[n - 1]?.title
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 space-y-4">
      <h2 id={`${id}-title`} className="text-title-lg text-foreground md:text-headline">
        {n}. {title}
      </h2>
      {children}
    </section>
  )
}

function H3({ children }: { children: ReactNode }) {
  return <h3 className="pt-2 text-body-lg font-semibold text-foreground">{children}</h3>
}

function P({ children }: { children: ReactNode }) {
  return <p className="text-body-lg leading-relaxed text-foreground/90">{children}</p>
}

function List({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-2 pl-5 text-body-lg leading-relaxed text-foreground/90 marker:text-muted-foreground">{children}</ul>
}

function A({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="text-brand-strong underline-offset-2 hover:underline">
      {children}
    </a>
  )
}
