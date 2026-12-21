# {{name}}

[Directus](https://directus.io), a headless CMS and data studio, running as an
Encore service. `server.ts` declares the infrastructure Directus needs, sets the
[configuration variables](https://directus.com/docs/configuration/general) it
reads, and starts it in the same process:

- a Postgres database (`{{ident}}`), whose schema Directus's own migrations manage
- an object storage bucket (`{{kebab}}-files`) for uploaded files, which
  `storage.ts` connects to Directus as a storage driver
- a Redis database (`{{kebab}}-cache`) for the cache, used in deployed
  environments, where Directus can run as several instances
- the `DirectusSecret` and `DirectusAdminPassword` secrets

Every start bootstraps Directus: the first one installs its system tables and
creates the admin user `admin@example.com`, and later ones apply the migrations
of a newer Directus version. Directus needs Node.js 26 or later.

## The blog

The first start also creates a `posts` collection with a few sample posts, and
the service serves the published ones as a small blog at `/{{name}}/blog`
(`blog.ts`). Edit a post in the Studio, give it a cover image or publish the
draft, and reload the blog to see the change. The blog reads the posts straight
from the database and serves cover images from the bucket, and it is a starting
point to replace with your own site, which can also read the posts from the
Directus API.

## Running it

With `encore run` running, the Studio is at
`http://localhost:4000/{{name}}/admin` and the blog at
`http://localhost:4000/{{name}}/blog`, through the service proxy. Log in as
`admin@example.com` with the password `directus`. The REST and GraphQL APIs are
served under the same path:

```sh
# Log in and keep the access token.
curl -s localhost:4000/{{name}}/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"directus"}'

# List the posts.
curl -s localhost:4000/{{name}}/items/posts -H 'Authorization: Bearer <access_token>'
```

## Serving it through a gateway

To reach Directus on a gateway, locally and once deployed, route its path to
the service in `encore.service.json`. Directus receives the requests with the
`/{{name}}` prefix removed.

```json
"expose": [{ "gateway": "api", "path": "/{{name}}/{*rest}" }]
```

If the app has no gateway yet, declare one in a directory of its own, such as
`api/encore.gateway.json`:

```json
{ "name": "api" }
```

The Studio is then at `/{{name}}/admin` on the gateway, for example
`http://api.localhost:4000/{{name}}/admin`.

## Secrets

Locally both secrets have development defaults. Set them for deployed
environments:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))" | encore secret set --service {{name}} --type production DirectusSecret
encore secret set --service {{name}} --type production DirectusAdminPassword
```

## Notes

- The database, Redis, file storage and the listen address always come from Encore. The other
  variables `server.ts` sets are defaults you can override, and Directus reads
  any other [configuration variable](https://directus.com/docs/configuration/general)
  from the environment, such as email settings.
- Change the admin's email address in the Studio after the first deploy: the
  address is only used to create the user.
- Directus loads its migrations and the Studio from `node_modules`, so
  `encore.service.json` keeps the Directus packages out of the bundle.
