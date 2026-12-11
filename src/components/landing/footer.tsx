import { Link } from '@tanstack/react-router'

// About, Contact, Privacy and Terms pages don't exist yet; kept on purpose.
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
        <span>
          <strong className="text-inverse">thirdnod</strong> · © {new Date().getFullYear()}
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
