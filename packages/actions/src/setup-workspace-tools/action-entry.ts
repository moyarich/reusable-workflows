import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { resolveSetupOutputs } from "@moyarich/workspace-tools/setup-workspace-tools/setup-workspace-tools";

const { values } = parseArgs({
  options: {
    "workspace-tools-source": { type: "string" },
    mode: { type: "string", default: "resolve" },
    workspace: { type: "string", default: process.env.GITHUB_WORKSPACE },
    "runner-temp": { type: "string", default: process.env.RUNNER_TEMP },
    "release-bin": { type: "string" },
    "github-output": { type: "string", default: process.env.GITHUB_OUTPUT },
  },
});
if (values["workspace-tools-source"] === undefined)
  throw new Error("workspace-tools-source is required");
const entries = resolveSetupOutputs({
  workspaceToolsSource: values["workspace-tools-source"],
  mode: values.mode,
  workspace: values.workspace,
  runnerTemp: values["runner-temp"],
  releaseBin: values["release-bin"],
});
if (values["github-output"])
  appendFileSync(
    values["github-output"],
    Object.entries(entries)
      .map(([key, value]) => `${key}=${value}\n`)
      .join(""),
  );
else process.stdout.write(JSON.stringify(entries) + "\n");
