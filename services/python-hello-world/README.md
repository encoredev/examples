# {{name}}

A minimal HTTP service on the Python standard library's `http.server`. It has no
dependencies, and answers a `GET` on any path under `/{{name}}` with a greeting.

## Routes

| Route | What it does |
| --- | --- |
| `GET /{{name}}`, `GET /{{name}}/...` | Answers `Hello from {{name}}!` as plain text. |

## Running it

`encore run` starts the service with `main.py`, which serves on the address Encore assigns
(`ENCORE_LISTEN_ADDR`). `encore service new` set up its environment with
[uv](https://docs.astral.sh/uv/) and wrote a `uv.lock`; commit it, since Encore's builds
install from it.

## Try it locally

With `encore run` running, call the service through the service proxy at
`localhost:4000/{{name}}`:

```bash
curl -s localhost:4000/{{name}}
# Hello from {{name}}!
```
