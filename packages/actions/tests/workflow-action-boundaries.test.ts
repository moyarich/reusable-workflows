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
  it("delegates release tag and preparation PR mutations to package-owned actions", () => {
    for (const file of [
      "reusable_release.yml",
      "reusable_release-npm-prepare.yml",
    ]) {
      const workflow = parse(readFileSync(new URL(file, workflows), "utf8"));
      for (const job of Object.values(workflow.jobs ?? {}) as {
        steps?: { run?: string }[];
      }[]) {
        for (const step of job.steps ?? []) {
          expect(step.run ?? "").not.toMatch(
            /\bgit\s+(?:tag|push)\b|\bgh\s+pr\s+create\b/,
          );
        }
      }
    }
  });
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

  it("requires package initialization before actions that invoke installed commands", () => {
    const dependent = new Set<string>();
    for (const entry of readdirSync(source, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === "setup-workspace-tools")
        continue;
      const directory = new URL(entry.name + "/", source);
      for (const name of readdirSync(directory)) {
        if (name !== "action.yml" && !name.endsWith(".sh")) continue;
        const content = readFileSync(new URL(name, directory), "utf8");
        const executable =
          name === "action.yml"
            ? (parse(content).runs?.steps ?? [])
                .map((step: { run?: string }) => step.run ?? "")
                .join("\n")
            : content;
        if (
          /(?:^|[;&|]|\$\(|\bthen\s+|\bdo\s+)\s*(?:(?:[A-Z_][A-Z0-9_]*=(?:"[^"]*"|'[^']*'|[^\s]+))\s+)*(?:workspace-tools|workspace-release|workspace-publish|workspace-prepare-release|workspace-release-identity|workspace-approved-release|workspace-package-lock|workspace-dependency-check|workspace-check-jsdoc|discover-packages|issue-dependency-tree|sim-version-resolver)(?=\s|$)/m.test(
            executable,
          )
        )
          dependent.add(entry.name);
      }
    }

    const violations: string[] = [];
    for (const file of readdirSync(workflows)) {
      if (!file.startsWith("reusable_") || !file.endsWith(".yml")) continue;
      const workflow = parse(readFileSync(new URL(file, workflows), "utf8"));
      for (const [jobName, job] of Object.entries(workflow.jobs ?? {}) as [
        string,
        { steps?: { uses?: string; name?: string }[] },
      ][]) {
        let initialized = false;
        for (const step of job.steps ?? []) {
          const action = step.uses?.match(
            /(?:^|\/)actions\/([^/@]+)(?:@[^ ]+)?$/,
          )?.[1];
          if (!action) continue;
          if (action === "setup-workspace-tools") initialized = true;
          if (dependent.has(action) && !initialized)
            violations.push(file + ": " + jobName + ": " + action);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("prohibits indirect Workspace Tools resolution in action runtimes", () => {
    const violations: string[] = [];
    for (const base of [source, distribution]) {
      for (const entry of readdirSync(base, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const directory = new URL(entry.name + "/", base);
        for (const name of readdirSync(directory)) {
          if (!/\.(?:yml|yaml|sh|mjs|js|cjs)$/.test(name)) continue;
          const content = readFileSync(new URL(name, directory), "utf8");
          if (
            /WORKSPACE_TOOLS_RESOLVE|workspace-tools-consumer\/resolve\.mjs|WORKSPACE_TOOLS_BIN|WORKSPACE_RELEASE_IDENTITY|outputs\.bin-dir|node\s+[^\n]*(?:workspace-(?:release|publish|prepare-release|release-identity|tools)|discover-packages|issue-dependency-tree)\.mjs/.test(
              content,
            )
          )
            violations.push(entry.name + "/" + name);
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
