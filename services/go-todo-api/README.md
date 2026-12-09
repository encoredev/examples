# {{name}}

A JSON REST API for todo items, written with Encore's Go API framework. The todos are kept
in memory, so they are lost when the service restarts: a starting point for a CRUD service.

## Routes

| Route | What it does |
| --- | --- |
| `GET /{{name}}/todos` | Lists every todo: `{"todos": [{"id": 1, "title": "...", "done": false}, ...]}`. |
| `POST /{{name}}/todos` | Creates a todo from `{"title": "..."}` and answers `201` with it. A missing or blank title gets `400`. |
| `GET /{{name}}/todos/{id}` | Answers the todo, or `404` if there is none. |
| `PATCH /{{name}}/todos/{id}` | Updates `{"title": "...", "done": true}`, either field optional, and answers the todo. |
| `DELETE /{{name}}/todos/{id}` | Deletes the todo and answers `200` with no body, or `404` if there is none. |

Errors are JSON like `{"code": "not_found", "message": "no such todo", "details": null}`.

## Try it locally

With `encore run` running, call the service through the service proxy at
`{{name}}.localhost:4000/{{name}}`:

```bash
curl -s {{name}}.localhost:4000/{{name}}/todos -d '{"title": "Write the docs"}'
# {"id":1,"title":"Write the docs","done":false}

curl -s {{name}}.localhost:4000/{{name}}/todos/1 -X PATCH -d '{"done": true}'
curl -s {{name}}.localhost:4000/{{name}}/todos
curl -s {{name}}.localhost:4000/{{name}}/todos/1 -X DELETE
```

Add routes to `API` in `main.go`. Encore reads the API from the code, so the dashboard
lists each route with its request and response types, and the doc comment on its handler.
