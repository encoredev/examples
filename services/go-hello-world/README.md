# {{name}}

A minimal Encore service with one endpoint, written with Encore's Go API framework. It
greets you by name: a starting point for your own endpoints in `main.go`.

## Routes

| Route | What it does |
| --- | --- |
| `GET /{{name}}/hello/{name}` | Answers `{"message": "Hello, <name>!"}`. |

## Try it locally

With `encore run` running, call the service through the service proxy at
`{{name}}.localhost:4000/{{name}}`:

```bash
curl -s {{name}}.localhost:4000/{{name}}/hello/World
# {"message":"Hello, World!"}
```

Add routes to `API` in `main.go`. Encore reads the API from the code, so the dashboard
lists each route with its request and response types, and the doc comment on its handler.
