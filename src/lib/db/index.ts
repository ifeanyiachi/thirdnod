import { neonConfig, Pool } from '@neondatabase/serverless'
import { drizzle, type NeonDatabase } from 'drizzle-orm/neon-serverless'
import ws from 'ws'
import { env } from '../env'

neonConfig.webSocketConstructor = ws

let _db: NeonDatabase | undefined

export const db = new Proxy({} as NeonDatabase, {
  get(_, prop) {
    if (!_db) {
      const pool = new Pool({ connectionString: env.DATABASE_URL })
      _db = drizzle({ client: pool })
    }
    return Reflect.get(_db, prop)
  },
})
