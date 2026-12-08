# {{name}}

A single Encore service, `hello`, written in Python on FastAPI, with one endpoint. The
`api` gateway (`gateway/encore.gateway.json`) exposes it.

## Run it

```bash
encore run
```

## Try it

```bash
curl http://api.localhost:4000/hello/World
# {"message":"Hello, World!"}
```

Add routes in `hello/main.py` and describe them in `hello/openapi.yaml`, so the
dashboard lists them.
