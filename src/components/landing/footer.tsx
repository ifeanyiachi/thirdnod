import { Link } from '@tanstack/react-router'
import { Logo } from '@/components/brand/logo'

// The Terms page doesn't exist yet; kept on purpose.
const LINKS: { label: string; to: string }[] = [
  { label: 'The wall of nods', to: '/wall' },
  { label: 'Gift shop', to: '/shop' },
  { label: 'About', to: '/about' },
  { label: 'Contact', to: '/contact' },
  { label: 'Privacy', to: '/privacy' },
  { label: 'Terms', to: '/terms' },
]

export function LandingFooter() {
  return (
    <footer className="bg-foreground px-4 py-10 text-inverse-muted sm:px-10">
      <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-5 text-body">
        <span className="flex items-center gap-3.5">
          <Logo markClassName="h-6 bg-brand-inverse" wordmarkClassName="h-4 bg-inverse" />
          <span>© {new Date().getFullYear()}</span>
        </span>
        <nav aria-label="Footer" className="flex flex-wrap gap-5">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to} className="transition-colors hover:text-inverse">
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  )
}
