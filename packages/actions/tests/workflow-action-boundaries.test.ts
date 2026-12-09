import { readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const root = new URL("../../../", import.meta.url);
const workflows = new URL(".github/workflows/", root);
const source = new URL("packages/actions/actions/", root);
const distribution = new URL("actions/", root);

describe("workflow action boundaries", () => {
  it("keeps direct Workspace Tools execution out of production workflow scripts", () => {
    const violations: string[] = [];
    for (const file of readdirSync(workflows)) {
      if (!file.startsWith("reusable_") || !file.endsWith(".yml")) continue;
      if (/^reusable_ci_/.test(file)) continue;
      const workflow = parse(readFileSync(new URL(file, workflows), "utf8"));
      for (const job of Object.values(workflow.jobs ?? {}) as {
        steps?: { run?: string; name?: string }[];
      }[]) {
        for (const step of job.steps ?? []) {
          const script = step.run ?? "";
          if (
            /WORKSPACE_TOOLS_RESOLVE|packages\/workspace-tools\/src\/|\bworkspace-prepare-release\b|node\s+[^\n]*actions\/(?:release\/[^\s]+\.mjs|cli\/index\.mjs)/.test(
              script,
            )
          ) {
            violations.push(file + ": " + (step.name ?? "unnamed step"));
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("keeps authored action shell scripts syntactically valid", () => {
    for (const entry of readdirSync(source, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const directory = new URL(entry.name + "/", source);
      for (const name of readdirSync(directory)) {
        if (!name.endsWith(".sh")) continue;
        const result = spawnSync(
          "bash",
          ["-n", fileURLToPath(new URL(name, directory))],
          { encoding: "utf8" },
        );
        expect(
          result.status,
          entry.name + "/" + name + ": " + result.stderr,
        ).toBe(0);
      }
    }
  });

  it("ships package-owned action manifests and scripts unchanged", () => {
    for (const entry of readdirSync(source, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      for (const name of readdirSync(new URL(entry.name + "/", source))) {
        if (name !== "action.yml" && !name.endsWith(".sh")) continue;
        const relative = entry.name + "/" + name;
        expect(
          readFileSync(new URL(relative, distribution), "utf8"),
          relative,
        ).toBe(readFileSync(new URL(relative, source), "utf8"));
      }
    }
  });
});
