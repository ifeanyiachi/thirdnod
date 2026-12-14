import { defineConfig } from 'drizzle-kit'
import { useLocalNeonProxy } from './src/lib/db/local-proxy'

// drizzle-kit connects with @neondatabase/serverless; route a local/CI database through the proxy.
useLocalNeonProxy(process.env.DATABASE_URL!)

export default defineConfig({
  out: './drizzle',
  schema: './src/lib/db/schema/index.ts',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
})
