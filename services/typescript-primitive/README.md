# {{name}}

Check a [Primitive](https://primitivesystems.dev/docs) background job before
you ask someone to approve a run. This private service estimates the credit
the active version would reserve. It never submits work or reserves credit.

## Try it locally

From your app, run the tests with synthetic responses and no account.

```sh
encore test --services {{name}}
```

With `encore run` running, call the service through its local proxy.

```sh
curl -i http://{{name}}.localhost:4000/{{name}}/estimate
```

Without a key, expect HTTP 503 and `Set PrimitiveReadKey`.

## Check your job

1. Choose a development project with an active job in
   [Primitive Settings](https://primitivesystems.dev/console/settings). Copy
   the workspace and project IDs into [index.ts](index.ts). Check the
   environment and job name there too. The example assumes you deployed
   the CLI starter job, `report`. Change the name to check your own job.
2. Under **API keys**, have the workspace owner choose **Read only** and
   **Issue key**. Use that project's key at the prompt below, then repeat
   the request. Keep the key out of source control.

```sh
encore secret set --service {{name}} PrimitiveReadKey
```

With a 120-second timeout and three attempts, each attempt includes a
60-second startup allowance. The maximum reservation is 540 seconds. At
a prepaid rate of 100 micro-USD per second, that's $0.054. In this example
the workspace has time available but the project budget is too low.

```json
{
  "job": "report",
  "versionId": "ver_11111111111111111111111111111111",
  "reservedSeconds": 540,
  "maxCreditMicroUsd": 54000,
  "withinWorkspaceAllowance": true,
  "withinProjectBudget": false
}
```

The [API](https://primitivesystems.dev/openapi.json) lists the 200 newest
non-retired versions. HTTP 409 means the active version wasn't visible.
For HTTP 502, check that the key is still valid and that the service has
the current secret. A temporary API failure can also cause this response.

Keep this route internal. Check the version and budget again before approval.
Capacity, prices and the active version can change, and other limits still apply.
