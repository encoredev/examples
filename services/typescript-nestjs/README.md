# {{name}}

A NestJS API that counts the words in an uploaded note. The controller stores the
file in a private bucket and publishes its SHA-256 digest to Pub/Sub. A subscriber
in the same service uses the digest to fetch the file and saves the count in Postgres.

## Add the service

If the CLI already generated this service, skip to [Try it locally](#try-it-locally).

[Install the Encore CLI v2](https://encore.dev/docs/installation) and use Node.js
22.18+ with npm. If you don't have an Encore app yet, run `encore app init` in
an empty directory.

From the app root, add the NestJS example as `packing`.

```bash
encore service new packing --template typescript-nestjs
```

The CLI installs the npm dependencies. Open `packing/README.md` for the commands
below with your service name filled in.

## Try it locally

Test and start the service from the app root.

```bash
encore test --services {{name}}
encore run
```

In another terminal, upload a nonempty UTF-8 text file smaller than 64 KiB.
Use the port Encore prints if it differs from 4000.

```bash
url=http://{{name}}.localhost:4000/{{name}}/notes
printf 'Pack with care\n' | curl -i -F 'file=@-;type=text/plain' "$url"
```

The API returns `202 Accepted` with a `digest`. Replace `DIGEST` below with that
value. If you see `404` while the subscriber is working, repeat the GET.

```bash
curl "$url/DIGEST"
# {"words":3}
```

## How it works

- [main.ts](src/main.ts) initializes Nest's default Express adapter and hands it
  to Encore's `run`. Nest keeps its controllers, decorators and file interceptor.
- [The controller](src/app.module.ts) validates the file before writing to the
  bucket. [The subscriber](src/notes.ts) stores one count per digest, even if a
  file is uploaded twice or a message is redelivered.
- [The tests](src/notes.test.ts) submit multipart requests, deliver the queued
  messages and read the results back over HTTP.

The upload and publish are separate writes. If publishing fails, resending the
same bytes uses the same key. If every upload must be processed, track pending
uploads durably and retry missed publications.

This template has no public gateway routes. A digest isn't an access token.
Before exposing either route, authenticate callers and check ownership.
See [Add file uploads and background jobs to an existing NestJS app](https://encore.dev/docs/guides/nestjs-file-uploads)
for an order-specific version and deployment to Google Cloud.
