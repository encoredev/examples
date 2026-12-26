type Target = { workspaceId: string; projectId: string; environment: string; job: string };
type Send = (url: string, init: RequestInit) => Promise<Response>;

function reply(status: number, body: object) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function count(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export async function estimate(target: Target, key: string, send: Send = fetch) {
  if (!key) return reply(503, { error: "Set PrimitiveReadKey" });
  if (!target.workspaceId || !target.projectId || !target.environment || !target.job) {
    return reply(503, { error: "Configure the job target in index.ts" });
  }

  const signal = AbortSignal.timeout(5000);
  async function request(path: string, input?: object) {
    const headers = new Headers({ Authorization: "Bearer " + key });
    if (input) headers.set("Content-Type", "application/json");
    const response = await send("https://primitivesystems.dev/v1/" + path, {
      method: input ? "POST" : "GET",
      body: input ? JSON.stringify(input) : undefined,
      redirect: "error",
      headers,
      signal,
    });
    if (!response.ok) throw new Error("API request failed");
    const data: unknown = await response.json();
    if (!record(data)) throw new Error("Invalid API response");
    return data;
  }

  try {
    const me = await request("me");
    if (me.workspaceId !== target.workspaceId || me.projectId !== target.projectId ||
        me.environment !== target.environment || !Array.isArray(me.scopes) ||
        me.scopes.length !== 1 || me.scopes[0] !== "read") {
      return reply(503, { error: "Check the target and the read-only key" });
    }

    const { items } = await request("jobs");
    if (!Array.isArray(items)) throw new Error("Invalid job list");
    const job = items.find((item: unknown) => record(item) && item.name === target.job);
    if (!record(job) || !job.activeVersionId || !Array.isArray(job.versions)) {
      return reply(409, { error: "No active version visible" });
    }
    const version = job.versions.find((v: unknown) => record(v) && v.id === job.activeVersionId);
    if (!record(version) || version.name !== target.job || version.active !== true ||
        typeof version.id !== "string" || version.id.length !== 36 || !/^ver_[a-f0-9]{32}$/.test(version.id)) {
      return reply(409, { error: "No active version visible" });
    }
    const { timeoutSeconds, maxAttempts } = version;
    if (!count(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > 3600 ||
        !count(maxAttempts) || maxAttempts < 1 || maxAttempts > 3) {
      throw new Error("Invalid execution limits");
    }
    const [quote, usage] = await Promise.all([
      request("estimates", { timeoutSeconds, maxAttempts }),
      request("usage"),
    ]);
    const { reservedSeconds, maxCreditMicroUsd } = quote;
    const { availableSeconds, remainingProjectSeconds } = usage;
    // Each possible attempt includes a 60-second startup allowance.
    if (!count(reservedSeconds) || reservedSeconds !== (timeoutSeconds + 60) * maxAttempts || !count(maxCreditMicroUsd) ||
        !count(availableSeconds) || !count(remainingProjectSeconds)) {
      throw new Error("Inconsistent estimate");
    }
    return reply(200, {
      job: target.job,
      versionId: version.id,
      reservedSeconds,
      maxCreditMicroUsd,
      withinWorkspaceAllowance: availableSeconds >= reservedSeconds,
      withinProjectBudget: remainingProjectSeconds >= reservedSeconds,
    });
  } catch {
    return reply(502, { error: "Estimate unavailable" });
  }
}
