import { createFileRoute, Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/')({
  component: HomePage,
})

function HomePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
      <h1 className="font-heading text-4xl font-normal tracking-tight">Thirdnod</h1>
      <p className="max-w-md text-center text-lg text-muted-foreground">
        Create, customize, and publicly share appreciation nods for the people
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
      <Link to="/open-workspace">
        <Button variant="outline" size="sm">
          Open a Workspace
        </Button>
      </Link>
      <Link
        to="/wall"
        className="mt-2 text-sm text-muted-foreground transition-colors hover:text-foreground hover:underline"
      >
        Explore the Wall of Gratitude
      </Link>
    </div>
  )
}
