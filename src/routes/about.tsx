import { createFileRoute, Link } from '@tanstack/react-router'
import { AboutBeliefs } from '@/components/about/about-beliefs'
import { AboutLetter } from '@/components/about/about-letter'
import { AboutPeople } from '@/components/about/about-people'
import { AboutYears } from '@/components/about/about-years'
import { LandingFooter } from '@/components/landing/footer'
import { PublicNav } from '@/components/layout/public-nav'

const VERSIONS = {
  a: { label: 'Letter', Page: AboutLetter },
  b: { label: 'Beliefs', Page: AboutBeliefs },
  c: { label: 'People', Page: AboutPeople },
  d: { label: 'Years', Page: AboutYears },
}
type Version = keyof typeof VERSIONS
const KEYS = Object.keys(VERSIONS) as Version[]

export const Route = createFileRoute('/about')({
  validateSearch: (search: Record<string, unknown>): { version?: Version } => ({
    version: KEYS.find((k) => k === search.version),
  }),
  head: () => ({
    meta: [
      { title: 'About us · Thirdnod' },
      {
        name: 'description',
        content: 'Why we made Thirdnod: so the people who did something for you find out what it meant.',
      },
    ],
  }),
  component: AboutPage,
})

function AboutPage() {
  const { version = 'a' } = Route.useSearch()
  const { Page } = VERSIONS[version]

  return (
    <div className="relative min-h-screen bg-background">
      <PublicNav activePage="about" floating />
      <main>
        <Page />
      </main>
      <LandingFooter />
      <VersionSwitcher version={version} />
    </div>
  )
}

/** Temporary: compares the four layouts. Remove with the losing layouts once one is picked. */
function VersionSwitcher({ version }: { version: Version }) {
  return (
    <nav
      aria-label="Page version"
      className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 gap-1 rounded-full border border-border bg-white p-1 shadow-lg"
    >
      {KEYS.map((v) => (
        <Link
          key={v}
          to="/about"
          search={{ version: v }}
          replace
          aria-current={version === v ? 'page' : undefined}
          className="flex min-h-11 items-center whitespace-nowrap rounded-full px-4 text-body font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/45 aria-[current=page]:bg-brand aria-[current=page]:text-white"
        >
          {VERSIONS[v].label}
        </Link>
      ))}
    </nav>
  )
}
