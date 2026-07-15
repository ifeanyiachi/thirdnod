import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/wall',
)({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/workspace/$slug/feed',
      params: { slug: params.slug },
    })
  },
})
