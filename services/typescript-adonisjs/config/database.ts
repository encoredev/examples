import app from '@adonisjs/core/services/app'
import { defineConfig } from '@adonisjs/lucid'
import { Database } from '@encore.dev/sdk/storage/postgres'

/**
 * The service's Postgres database. Encore runs it locally with `encore run`
 * and provisions it in your cloud on deploy. Lucid's own migrations manage
 * the schema, so the database has no Encore migrations directory.
 */
const db = new Database('{{ident}}')

const dbConfig = defineConfig({
  connection: 'pg',

  connections: {
    pg: {
      client: 'pg',

      /**
       * Admin access, since the migrations create and alter tables. Pass the
       * connection string as `connectionString`: locally it points at a Unix
       * socket, which the `pg` driver only reads from that option.
       */
      connection: { connectionString: db.admin().connectionString },

      migrations: {
        naturalSort: true,
        paths: ['database/migrations'],
      },

      schemaGeneration: {
        enabled: true,
        rulesPaths: ['./database/schema_rules.js'],
      },

      debug: app.inDev,
    },
  },
})

export default dbConfig
