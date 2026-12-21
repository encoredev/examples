// Bundle the deterministic Workflow separately. Temporal's native Worker
// and its dependencies need to remain regular Node.js packages.
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { bundleWorkflowCode } from "@temporalio/worker";

const out = process.env.ENCORE_OUTPUT_DIR;
if (!out) throw new Error("Set ENCORE_OUTPUT_DIR to the release directory");
await mkdir(out, { recursive: true });
execFileSync("tsc", ["--outDir", out], { stdio: "inherit" });
const bundle = await bundleWorkflowCode({ workflowsPath: join(process.cwd(), "workflows.ts") });
await writeFile(join(out, "workflow-bundle.js"), bundle.code);
for (const name of ["package.json", "package-lock.json"]) {
  await copyFile(name, join(out, name));
}
execFileSync("npm", ["ci", "--omit=dev"], { cwd: out, stdio: "inherit" });
