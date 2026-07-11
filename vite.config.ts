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
  ssr: {
    external: ['ws', '@neondatabase/serverless'],
    noExternal: ['@base-ui/react', '@base-ui/utils'],
  },
  plugins: [
    tailwindcss(),
    tanstackStart({
      srcDirectory: 'src',
    }),
    viteReact(),
    nitro({
      preset: 'vercel',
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
