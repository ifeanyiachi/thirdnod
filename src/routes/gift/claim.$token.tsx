import { createFileRoute, redirect } from '@tanstack/react-router'

/** The address gift links had before they were shortened. Those already sent have to keep working. */
export const Route = createFileRoute('/gift/claim/$token')({
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/gift/$token', params, replace: true })
  },
})
