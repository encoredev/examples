# {{name}}

An [AdonisJS](https://adonisjs.com) API, based on the official API starter kit: signup, login and
token authentication on Lucid models. Encore provisions the Postgres database; Lucid's own
migrations manage its schema.

## Add the service

If the CLI already generated this service, skip to [Try it locally](#try-it-locally).

[Install the Encore CLI v2](https://encore.dev/docs/installation) and Node.js 24+ with npm.
If you don't have an Encore app yet, run `encore app init` in an empty directory.
From the app root, add the service and start it.

```bash
encore service new accounts --template typescript-adonisjs
encore run
```

Use the requests in `accounts/README.md` to try the API.

## Routes

The routes are mounted under `/{{name}}`. The template doesn't expose them through a gateway.

| Route | What it does |
| --- | --- |
| `GET /{{name}}` | Answers `{"hello": "world"}`. |
| `POST /{{name}}/auth/signup` | Creates a user from `{"fullName", "email", "password", "passwordConfirmation"}` and answers with an access token. |
| `POST /{{name}}/auth/login` | Answers an access token for `{"email", "password"}`. |
| `GET /{{name}}/account/profile` | Answers the signed-in user. Needs `Authorization: Bearer <token>`. |
| `POST /{{name}}/account/logout` | Revokes the token in use. |

## Running it

`encore run` starts the service with the `dev:encore` script: it applies Lucid's migrations
(`node ace migration:run`) and then starts the AdonisJS dev server. A deployed instance does the
same with `start:encore`, on the build `build:encore` makes. AdonisJS migrations take a lock, so
instances starting at once don't apply them twice.

`start/env.ts` fills in what AdonisJS needs to start, so the service runs without a `.env`
file: the address Encore assigns (`ENCORE_LISTEN_ADDR`), the `APP_KEY` from an Encore secret,
and defaults for the rest. A variable you set yourself takes precedence.

`bin/server.ts` wraps the HTTP server with `instrumentHTTP`, so every request gets a trace with
its database queries, and finishes in-flight requests before the service stops.

## Database

The database is named `{{ident}}` and declared in `config/database.ts`, which gives its
connection string to Lucid. It uses admin access, since the migrations create and alter tables,
and has no Encore migrations directory: the schema is Lucid's, in `database/migrations`.

After adding a migration with `node ace make:migration`, restart `encore run` to apply it.

## Secrets

`AppKey` is the `APP_KEY` AdonisJS encrypts cookies and signs values with. Locally a fixed
development key stands in until you set it; deployed environments need it:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))" | encore secret set --service {{name}} AppKey
```

## Try it locally

With `encore run` running, call the service through the service proxy at
`{{name}}.localhost:4000/{{name}}`:

```bash
curl -s {{name}}.localhost:4000/{{name}}/auth/signup -H 'Content-Type: application/json' \
  -d '{"fullName": "Ada", "email": "ada@example.com", "password": "secret-pass-123", "passwordConfirmation": "secret-pass-123"}'
# {"data": {"token": "oat_...", "user": {...}}}

curl -s {{name}}.localhost:4000/{{name}}/auth/login -H 'Content-Type: application/json' \
  -d '{"email": "ada@example.com", "password": "secret-pass-123"}'

curl -s {{name}}.localhost:4000/{{name}}/account/profile -H 'Authorization: Bearer oat_...'
```

To serve the routes publicly, expose them on one of your app's gateways in
`encore.service.json`, e.g. `"expose": [{ "gateway": "api", "path": "/{{name}}/{*rest}" }]`.

## Layout

- `start/routes.ts` — the routes, all under `/{{name}}`.
- `start/env.ts` — the environment AdonisJS validates, filled in from Encore.
- `config/database.ts` — the Postgres declaration and Lucid's connection to it.
- `bin/server.ts` — the HTTP entrypoint, traced and shut down gracefully by Encore.
- `app/` — controllers, models, validators and transformers from the starter kit.
- `database/migrations/` — the users and access tokens tables.
