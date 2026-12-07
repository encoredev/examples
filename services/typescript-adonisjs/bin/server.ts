/*
|--------------------------------------------------------------------------
| HTTP server entrypoint
|--------------------------------------------------------------------------
|
| The "server.ts" file is the entrypoint for starting the AdonisJS HTTP
| server. Either you can run this file directly or use the "serve"
| command to run this file and monitor file changes
|
*/

await import('reflect-metadata')
const { createServer } = await import('node:http')
const { Ignitor, prettyPrintError } = await import('@adonisjs/core/ignitor')
const { instrumentHTTP } = await import('@encore.dev/sdk/tracing/node')
const { onShutdown } = await import('@encore.dev/sdk/shutdown')

/**
 * URL to the application root. AdonisJS need it to resolve
 * paths to file and directories for scaffolding commands
 */
const APP_ROOT = new URL('../', import.meta.url)

/**
 * The importer is used to import files in context of the
 * application.
 */
const IMPORTER = (filePath: string) => {
  if (filePath.startsWith('./') || filePath.startsWith('../')) {
    return import(new URL(filePath, APP_ROOT).href)
  }
  return import(filePath)
}

new Ignitor(APP_ROOT, { importer: IMPORTER })
  .tap((app) => {
    app.booting(async () => {
      await import('#start/env')
    })
    /**
     * Encore handles SIGTERM: in-flight requests finish before the process
     * exits and telemetry is flushed.
     */
    onShutdown(() => app.terminate())
  })
  .httpServer()
  /**
   * Wrapping the server gives every request a trace in Encore, with the
   * database queries it makes.
   */
  .start((handler) => createServer(instrumentHTTP(handler)))
  .catch((error) => {
    process.exitCode = 1
    prettyPrintError(error)
  })
