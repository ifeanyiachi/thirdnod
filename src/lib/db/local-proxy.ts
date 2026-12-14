import { neonConfig } from '@neondatabase/serverless'

/**
 * Local/CI Postgres sits behind Neon's local proxy (ghcr.io/timowilhelm/local-neon-http-proxy,
 * port 4444), reached via `db.localtest.me` (resolves to 127.0.0.1). Points the serverless driver's
 * WebSocket (Pool) and HTTP (neon()) transports at it. Any other host, i.e. real Neon, is untouched.
 */
export function useLocalNeonProxy(connectionString: string) {
  if (new URL(connectionString).hostname !== 'db.localtest.me') return
  neonConfig.useSecureWebSocket = false
  neonConfig.wsProxy = (host) => `${host}:4444/v1`
  neonConfig.fetchEndpoint = (host) => `http://${host}:4444/sql`
}
