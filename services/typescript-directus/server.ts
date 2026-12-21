import { spawnSync } from 'node:child_process'
import http from 'node:http'
import { syncBuiltinESMExports } from 'node:module'
import { appMeta } from '@encore.dev/sdk/env'
import { secret } from '@encore.dev/sdk/config'
import { Database } from '@encore.dev/sdk/storage/postgres'
import { Database as Redis } from '@encore.dev/sdk/storage/redis'
import { instrumentHTTP } from '@encore.dev/sdk/tracing/node'
import { StorageManager } from '@directus/storage'
import { blogHandler, seedBlog } from './blog.ts'
import { EncoreBucketDriver } from './storage.ts'

// The path the service is mounted under.
const prefix = '/{{name}}'

// Directus's own migrations manage the schema, so it connects with admin access.
const db = new Database('{{ident}}')

// Shared cache and messages for when Directus runs as several instances.
const redis = new Redis('{{kebab}}-cache')

/**
 * The secret Directus signs tokens with: a random string of at least 32
 * characters. Locally a fixed development secret stands in until you set it.
 */
const directusSecret = secret('DirectusSecret')

/**
 * The password of the first admin user (admin@example.com), created on the
 * first start. Locally it defaults to "directus".
 */
const adminPassword = secret('DirectusAdminPassword')

const local = appMeta().environment.cloud === 'local'
const env = process.env

// Locally the connection string points at a Unix socket and has no hostname,
// which knex only parses with one in place.
env.DB_CLIENT = 'pg'
env.DB_CONNECTION_STRING = db.admin().connectionString.replace('@/', '@localhost/')

// Locally Directus runs as a single process and keeps its cache in memory.
if (!local) {
  env.REDIS = redis.connectionString
  env.CACHE_ENABLED ||= 'true'
  env.CACHE_STORE ||= 'redis'
  env.CACHE_AUTO_PURGE ||= 'true'
  // Scheduled Flows run once across all instances, not once per instance.
  env.SYNCHRONIZATION_STORE ||= 'redis'
}

// Encore passes the address to listen on as ENCORE_LISTEN_ADDR (host:port).
const addr = env.ENCORE_LISTEN_ADDR
if (addr) {
  env.HOST = addr.slice(0, addr.lastIndexOf(':'))
  env.PORT = addr.slice(addr.lastIndexOf(':') + 1)
}

// The Studio and the links Directus generates are relative to the prefix.
env.PUBLIC_URL ||= prefix
env.SECRET ||= directusSecret() || (local ? 'local-development-only-secret-0123456789' : '')
env.ADMIN_EMAIL ||= 'admin@example.com'
env.ADMIN_PASSWORD ||= adminPassword() || (local ? 'directus' : '')
env.STORAGE_LOCATIONS ||= 'encore'

// Whether Directus is about to be installed on an empty database.
const installed = await db.queryRow`SELECT to_regclass('directus_collections') IS NOT NULL AS installed`
const fresh = !installed?.installed

// Install Directus's system tables on the first start and migrate them on
// later ones, creating the first admin user along with them.
const bootstrap = spawnSync(process.execPath, ['node_modules/directus/cli.js', 'bootstrap'], {
  stdio: 'inherit',
})
if (bootstrap.status !== 0) process.exit(bootstrap.status ?? 1)

// Uploaded files go to the Encore bucket instead of the container's disk.
const { _cache } = await import('@directus/api/storage/index')
const storage = new StorageManager()
storage.registerDriver('encore', EncoreBucketDriver as never)
storage.registerLocation('encore', { driver: 'encore', options: {} })
_cache.storage = storage

// A blog with a few sample posts, the first time Directus starts.
if (fresh) await seedBlog()
const blog = blogHandler(db.read(), prefix)

// Directus serves its routes from the root, so requests through a gateway lose
// the prefix before they reach it, the blog takes the paths under /blog, and
// wrapping the server gives every request a trace in Encore. Directus imports node:http as a namespace, which only sees
// the change once the built-in module's exports are synced.
const createServer = http.createServer
http.createServer = ((handler: http.RequestListener) =>
  createServer(
    instrumentHTTP(async (req, res) => {
      if (req.url === prefix || req.url?.startsWith(`${prefix}/`)) {
        req.url = req.url.slice(prefix.length) || '/'
      }
      const served = await blog(req, res).catch((err) => {
        console.error(err)
        res.writeHead(500).end()
        return true
      })
      if (!served) handler(req, res)
    }),
  )) as typeof http.createServer
syncBuiltinESMExports()

// Start the API the way the `directus start` command does, in this process so
// the storage location and the server wrapper above apply.
process.argv.splice(2, Infinity, 'start')
await import('@directus/api/cli/run.js')
