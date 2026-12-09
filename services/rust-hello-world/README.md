# {{name}}

A minimal HTTP service built on [Axum](https://github.com/tokio-rs/axum). It answers every
request under `/{{name}}` with `Hello from {{name}}!`. A starting point: replace `greet` in
`src/main.rs` with your own routes.

`main` serves the app with `encore::run(app)`, on the address Encore assigns the service. Each
request gets a trace, and the service shuts down gracefully: on stop, the requests in flight
finish first.

## Routes

| Route | What it does |
| --- | --- |
| `ANY /{{name}}`, `ANY /{{name}}/*` | Answers `200` with the greeting as plain text. |

## Try it locally

With `encore run` running, call the service through the service proxy at
`{{name}}.localhost:4000/{{name}}`:

```bash
curl -s {{name}}.localhost:4000/{{name}}
# Hello from {{name}}!
```
