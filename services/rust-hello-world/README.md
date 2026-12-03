# {{name}}

A minimal HTTP service built on the Rust standard library, with no dependencies. It answers
every request under `/{{name}}` with `Hello from {{name}}!`. A starting point: replace
`serve` in `src/main.rs` with your own handler, or add a web framework such as Axum.

## Routes

| Route | What it does |
| --- | --- |
| `ANY /{{name}}`, `ANY /{{name}}/*` | Answers `200` with the greeting as plain text. |

## Try it locally

With `encore run` running, call the service through the service proxy at
`localhost:4000/{{name}}`:

```bash
curl -s localhost:4000/{{name}}
# Hello from {{name}}!
```
