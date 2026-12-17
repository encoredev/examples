import { defineConfig, stores } from '@adonisjs/limiter'

/**
 * Limits are kept in the service's Postgres database, so every instance of the
 * service counts against the same ones.
 */
const limiterConfig = defineConfig({
  default: 'database',
  stores: {
    database: stores.database({ tableName: 'rate_limits' }),
  },
})

export default limiterConfig

declare module '@adonisjs/limiter/types' {
  export interface LimitersList extends InferLimiters<typeof limiterConfig> {}
}
