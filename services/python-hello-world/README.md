# {{name}}

A minimal HTTP service on [FastAPI](https://fastapi.tiangolo.com/). It answers a `GET` on
any path under `/{{name}}` with a greeting. A starting point: replace `greet` in `main.py` with
your own routes.

## Routes

| Route | What it does |
| --- | --- |
| `GET /{{name}}`, `GET /{{name}}/...` | Answers `Hello from {{name}}!` as plain text. |

## Running it

`encore run` starts the service with `main.py`, which serves the app with `encore.run(app)`,
on Encore's own HTTP server, where Encore assigns the service. Each request gets a trace, and
the service shuts down gracefully: on stop, the requests in flight finish first.
`encore service new` set up its environment with [uv](https://docs.astral.sh/uv/) and wrote a
`uv.lock`; commit it, since Encore's builds install from it.

## Try it locally

With `encore run` running, call the service through the service proxy at
`{{name}}.localhost:4000/{{name}}`:

```bash
curl -s {{name}}.localhost:4000/{{name}}
# Hello from {{name}}!
```
