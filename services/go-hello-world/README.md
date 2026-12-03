# {{name}}

A minimal HTTP service with no dependencies, built on the Go standard library. It answers
every request under `/{{name}}` with a greeting: a starting point for your own routes in
`main.go`.

## Try it locally

With `encore run` running, call the service through the service proxy at
`localhost:4000/{{name}}`:

```bash
curl -s localhost:4000/{{name}}
# Hello from {{name}}!
```
