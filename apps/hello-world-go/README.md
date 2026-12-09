# {{name}}

A single Encore service, `hello`, written in Go, with one endpoint. The `api` gateway
(`gateway/encore.gateway.json`) exposes it.

## Run it

```bash
encore run
```

## Try it

```bash
curl http://api.localhost:4000/hello/World
# {"message":"Hello, World!"}
```

Add routes to `API` in `hello/main.go`. Encore reads the API from the code, so the
dashboard lists each route with its request and response types, and the doc comment on
its handler.
