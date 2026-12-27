import dns from 'node:dns'
import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { nitro } from 'nitro/vite'

dns.setServers(['8.8.8.8', '8.8.4.4'])

export default defineConfig({
  server: {
    port: 3100,
  },
  resolve: {
    tsconfigPaths: true,
  },
  build: {
    // Vite inlines small files as data: URLs, which our font-src policy blocks.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
  },
  ssr: {
    // use-sync-external-store: Base UI needs it, and it is CommonJS. Bundled here it keeps a
    // runtime require('react'), a second copy (or none, on Vercel), and pages with a Select or
    // Popover fail to render on the server. Left external, Nitro bundles it with the app's React.
    external: ['ws', '@neondatabase/serverless', 'use-sync-external-store'],
    noExternal: ['@base-ui/react', '@base-ui/utils'],
  },
  plugins: [
    tailwindcss(),
    tanstackStart({
      srcDirectory: 'src',
    }),
    viteReact(),
    nitro({
      // Vercel sets VERCEL=1 during its builds; anywhere else builds the Node
      // server (.output/server/index.mjs) for a VPS. NITRO_PRESET overrides both.
      preset: process.env.NITRO_PRESET ?? (process.env.VERCEL ? 'vercel' : 'node-server'),
      // Nitro v3 only scans server/ (middleware/) when serverDir is set.
      serverDir: './server',
      // sharp 0.35 only has 'import' and 'require' entry points. This Nitro looks for neither, and
      // then bundles sharp without its native files, which breaks every page.
      exportConditions: ['import'],
      experimental: { tasks: true },
      routeRules: {
        '/**': {
          headers: {
            'X-Content-Type-Options': 'nosniff',
            'X-Frame-Options': 'DENY',
            'Referrer-Policy': 'strict-origin-when-cross-origin',
            'Permissions-Policy': 'camera=(), microphone=(self), geolocation=()',
            'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
            'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' https://fonts.gstatic.com https:; connect-src 'self' https://api.paystack.co; media-src 'self' blob: https:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
          },
        },
      },
    }),
  ],
})
