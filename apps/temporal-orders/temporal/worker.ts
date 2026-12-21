import { start } from "@encore.dev/sdk";
import * as shutdown from "@encore.dev/sdk/shutdown";
import { NativeConnection, Runtime, Worker } from "@temporalio/worker";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as activities from "./activities.ts";
import { namespaceName, options, taskQueue } from "./connection.ts";

await start();
shutdown.watchSignals();
// Let Encore handle the signals once, including the worker's graceful drain.
Runtime.install({ shutdownSignals: [] });
const connection = await NativeConnection.connect(options);
const codePath = fileURLToPath(new URL("./workflow-bundle.js", import.meta.url));
const worker = await Worker.create({
  connection,
  namespace: namespaceName,
  taskQueue,
  activities,
  ...(existsSync(codePath)
    ? { workflowBundle: { codePath } }
    : { workflowsPath: fileURLToPath(new URL("./workflows.ts", import.meta.url)) }),
});
const polling = worker.run().finally(() => connection.close());
shutdown.onShutdown(() => {
  if (worker.getState() === "RUNNING") worker.shutdown();
  return polling;
});
await polling;
