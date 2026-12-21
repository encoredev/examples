import { secret } from "@encore.dev/sdk/config";
import { appMeta } from "@encore.dev/sdk/env";

/** Temporal Cloud endpoint, including port, from the namespace page. */
const address = secret("TemporalAddress");
/** Full namespace name shown in Temporal Cloud. */
const namespace = secret("TemporalNamespace");
/** API key for a Temporal Cloud service account with access to this namespace. */
const apiKey = secret("TemporalApiKey");

export const local = appMeta().environment.cloud === "local";
export const taskQueue = "orders";
export const options = local
  ? { address: "localhost:7233" }
  : { address: address(), tls: true, apiKey: apiKey() };
export const namespaceName = local ? "default" : namespace();
