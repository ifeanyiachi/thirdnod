/// <reference types="vite/client" />
import type { ReactNode } from 'react'
import {
  Outlet,
  createRootRoute,
  HeadContent,
  Scripts,
} from '@tanstack/react-router'
import { ErrorScreen } from '@/components/error-screen'
import { pageContentPolicy } from '@/lib/content-policy'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  errorComponent: ErrorScreen,
  headers: ({ ssr }) => (ssr?.nonce ? { 'Content-Security-Policy': pageContentPolicy(ssr.nonce, process.env.R2_PUBLIC_URL) } : undefined),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { title: 'Thirdnod — Share Appreciation' },
      {
        name: 'description',
        content:
          'Create, customize, and publicly share appreciation nods for the people who matter.',
      },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/favicon.ico' },
    ],
  }),
  component: RootComponent,
})

function RootComponent() {
  return (
    <RootDocument>
      <Outlet />
    </RootDocument>
  )
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body className="min-h-screen bg-background font-sans antialiased">
        {children}
        <Scripts />
      </body>
    </html>
  )
}
