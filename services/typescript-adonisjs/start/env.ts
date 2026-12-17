/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| Encore supplies what the app needs to start, so it runs without a .env
| file: the address to listen on, the APP_KEY from an Encore secret, and
| defaults for the rest. A variable you set yourself (in a .env file next
| to encore.service.json, or in the shell) takes precedence.
|
*/

import { Env } from '@adonisjs/core/env'
import { appMeta } from '@encore.dev/sdk/env'
import { secret } from '@encore.dev/sdk/config'

/**
 * The key AdonisJS encrypts cookies and signs values with: a random string of
 * at least 32 characters. Locally a fixed development key stands in until you
 * set it; deployed environments need it.
 */
const appKey = secret('AppKey')

const local = appMeta().environment.cloud === 'local'

// Encore passes the address to listen on as ENCORE_LISTEN_ADDR (host:port).
const addr = process.env.ENCORE_LISTEN_ADDR
if (addr) {
  process.env.HOST = addr.slice(0, addr.lastIndexOf(':'))
  process.env.PORT = addr.slice(addr.lastIndexOf(':') + 1)
}

process.env.NODE_ENV ||= local ? 'development' : 'production'
process.env.HOST ||= '127.0.0.1'
process.env.PORT ||= '3333'
process.env.LOG_LEVEL ||= 'info'
process.env.APP_URL ||= 'http://localhost:4000'
process.env.SESSION_DRIVER ||= 'cookie'
process.env.APP_KEY ||= appKey() || (local ? 'local-development-only-key-0123456789' : '')

export default await Env.create(new URL('../', import.meta.url), {
  // Node
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.string(),

  // App
  APP_KEY: Env.schema.secret(),
  APP_URL: Env.schema.string({ format: 'url', tld: false }),

  // Session
  SESSION_DRIVER: Env.schema.enum(['cookie', 'memory', 'database'] as const),
})
