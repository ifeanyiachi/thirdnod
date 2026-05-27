import { createFileRoute, Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/')({
  component: HomePage,
})

function HomePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-4xl font-bold tracking-tight">JoyNotes</h1>
      <p className="max-w-md text-center text-lg text-muted-foreground">
        Create, customize, and publicly share appreciation notes for the people
        who matter.
      </p>
      <div className="flex gap-3">
        <Link to="/login">
          <Button variant="outline">Sign in</Button>
        </Link>
        <Link to="/signup">
          <Button>Get started</Button>
        </Link>
      </div>
    </div>
  )
}
