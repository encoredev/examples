# {{name}}

A minimal HTTP service, running on Bun with `Bun.serve` and traced by Encore. It answers
every request under `/{{name}}` with a greeting: a starting point for your own routes in
`index.ts`.

## Try it locally

With `encore run` running, call the service through the service proxy at
`{{name}}.localhost:4000/{{name}}`:

```bash
curl -s {{name}}.localhost:4000/{{name}}
# Hello from {{name}}!
```
