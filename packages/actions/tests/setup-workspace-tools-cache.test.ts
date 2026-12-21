import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";

const actionDir = fileURLToPath(
  new URL("../actions/setup-workspace-tools/", import.meta.url),
);
const sha = "a".repeat(40);
const nextSha = "b".repeat(40);
const build = "npm run build --workspace @moyarich/workspace-tools";
const repo = "https://github.com/moyarich/reusable-workflows.git";

function withTemp<T>(run: (root: string) => T): T {
  const root = mkdtempSync(join(tmpdir(), "workspace-tools-cache-"));
  try {
    return run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function outputs(path: string) {
  return Object.fromEntries(
    readFileSync(path, "utf8")
      .trimEnd()
      .split("\n")
      .map((line) => {
        const i = line.indexOf("=");
        return [line.slice(0, i), line.slice(i + 1)];
      }),
  );
}

function identity(overrides: Record<string, string> = {}) {
  return withTemp((root) => {
    const bin = join(root, "bin");
    mkdirSync(bin);
    writeFileSync(
      join(bin, "git"),
      '#!/usr/bin/env bash\n[[ "$*" == *"ls-remote --exit-code ' +
        repo +
        '"* ]] || exit 1\nprintf "%s\\n" "$MOCK_REFS"\n',
      { mode: 0o755 },
    );
    writeFileSync(
      join(bin, "npm"),
      '#!/usr/bin/env bash\nprintf "%s\\n" "$MOCK_NPM_VERSION"\n',
      { mode: 0o755 },
    );
    const output = join(root, "output");
    const r = spawnSync("bash", [join(actionDir, "prepare-cache.sh")], {
      env: {
        ...process.env,
        PATH: bin + ":" + process.env.PATH,
        GITHUB_OUTPUT: output,
        MODE: "upstream",
        VALUE: sha,
        BUILD_COMMAND: build,
        CACHE_ALLOWED: "true",
        GH_TOKEN: "",
        RUNNER_OS: "Linux",
        RUNNER_ARCH: "X64",
        ImageOS: "ubuntu24",
        MOCK_NPM_VERSION: "11.0.0",
        MOCK_REFS: "",
        ...overrides,
      },
      encoding: "utf8",
    });
    expect(r.status, r.stderr).toBe(0);
    return outputs(output);
  });
}

describe("Workspace Tools cache identity", () => {
  it("reuses exact keys and distinguishes commits, runtimes and runner images", () => {
    const first = identity();
    expect(first.value).toBe(sha);
    expect(first.key).toMatch(/^workspace-tools-v1-[a-f0-9]{64}$/);
    expect(identity()).toEqual(first);
    for (const change of [
      { VALUE: nextSha },
      { RUNNER_OS: "macOS" },
      { RUNNER_ARCH: "ARM64" },
      { ImageOS: "ubuntu22" },
      { MOCK_NPM_VERSION: "11.1.0" },
    ]) {
      expect(identity(change as Record<string, string>).key).not.toBe(
        first.key,
      );
    }
  });

  it("pins branches and peeled tags before cache lookup", () => {
    expect(
      identity({
        VALUE: "refs/heads/main",
        MOCK_REFS: sha + "\trefs/heads/main",
      }),
    ).toEqual(identity());
    expect(
      identity({
        VALUE: "refs/tags/v1",
        MOCK_REFS: sha + "\trefs/tags/v1\n" + nextSha + "\trefs/tags/v1^{}",
      }),
    ).toEqual(identity({ VALUE: nextSha }));
  });

  it("uses version-specific registry keys and bypasses mutable and custom builds", () => {
    const registry = identity({ MODE: "registry", VALUE: "0.3.0" });
    expect(registry.key).not.toBe("");
    expect(registry.key).not.toBe(
      identity({ MODE: "registry", VALUE: "0.4.0" }).key,
    );
    for (const change of [
      { MODE: "registry", VALUE: "latest" },
      { MODE: "current", VALUE: "" },
      { BUILD_COMMAND: "custom build" },
      { CACHE_ALLOWED: "false", VALUE: "refs/heads/main" },
    ]) {
      expect(identity(change as Record<string, string>).key).toBe("");
    }
  });
});

describe("Workspace Tools cache validation", () => {
  it.each([
    ["true", "key", true, true],
    ["true", "other-key", true, false],
    ["true", "key", false, false],
    ["false", "key", true, false],
    ["", "key", true, false],
  ])(
    "checks cache hit=%s marker=%s complete=%s",
    (hit, marker, complete, ready) => {
      withTemp((root) => {
        const prefix = join(root, "workspace-tools-consumer");
        const bin = join(prefix, "node_modules/.bin");
        const pkg = join(prefix, "node_modules/@moyarich/workspace-tools");
        mkdirSync(bin, { recursive: true });
        mkdirSync(pkg, { recursive: true });
        writeFileSync(join(pkg, "package.json"), "{}");
        writeFileSync(join(prefix, ".workspace-tools-cache-key"), marker);
        for (const name of [
          "workspace-release",
          "workspace-publish",
          ...(complete ? ["workspace-tools"] : []),
        ]) {
          writeFileSync(join(bin, name), "", { mode: 0o755 });
        }
        const output = join(root, "output");
        const result = spawnSync(
          "bash",
          [join(actionDir, "validate-cache.sh")],
          {
            env: {
              ...process.env,
              RUNNER_TEMP: root,
              CACHE_KEY: "key",
              CACHE_HIT: hit,
              GITHUB_OUTPUT: output,
            },
            encoding: "utf8",
          },
        );
        expect(result.status, result.stderr).toBe(0);
        expect(outputs(output).ready).toBe(String(ready));
        expect(existsSync(prefix)).toBe(ready);
      });
    },
  );

  it("skips checkout, build and install only after validated restore, then exports PATH", () => {
    const action = parse(readFileSync(join(actionDir, "action.yml"), "utf8"));
    const steps = action.runs.steps as {
      name: string;
      if?: string;
      id?: string;
      run?: string;
      with?: Record<string, string>;
    }[];
    for (const name of [
      "Checkout upstream Workspace Tools",
      "Build upstream Workspace Tools",
      "Install Workspace Tools package for consumers",
    ]) {
      expect(steps.find((step) => step.name === name)?.if).toContain(
        "steps.cache-status.outputs.ready != 'true'",
      );
    }
    expect(
      steps.find((step) => step.id === "cache")?.with?.["restore-keys"],
    ).toBeUndefined();
    expect(steps.find((step) => step.id === "package")?.run).toContain(
      'echo "$prefix/node_modules/.bin" >> "$GITHUB_PATH"',
    );
    expect(steps.findIndex((step) => step.id === "package")).toBeLessThan(
      steps.findIndex((step) => step.name === "Save installed Workspace Tools"),
    );
  });
});

describe("npm publish Workspace Tools cache reuse", () => {
  const workflow = (name: string) =>
    parse(
      readFileSync(
        new URL("../../../.github/workflows/" + name + ".yml", import.meta.url),
        "utf8",
      ),
    );

  it("restores tooling before upgrading npm for registry publication", () => {
    const jobs = workflow("reusable_npm-publish").jobs;
    for (const name of ["publish-package", "publish-matrix"]) {
      const steps = jobs[name].steps as {
        name?: string;
        uses?: string;
        run?: string;
      }[];
      const setup = steps.findIndex((step) =>
        step.uses?.endsWith("/setup-workspace-tools"),
      );
      const upgrade = steps.findIndex((step) =>
        step.run?.includes("npm install --global"),
      );
      expect(setup).toBeGreaterThanOrEqual(0);
      expect(upgrade).toBeGreaterThan(setup);
    }
  });

  it("warms the shared tooling cache before the bulk publication matrix", () => {
    const jobs = workflow("reusable_bulk-npm-publish").jobs;
    expect(jobs.discover.uses).toContain("reusable_discover-packages.yml");
    expect(jobs.plan.needs).toBe("discover");
    expect(
      jobs.plan.steps.some((step: { uses?: string }) =>
        step.uses?.endsWith("/setup-workspace-tools"),
      ),
    ).toBe(true);
    for (const [name, job] of Object.entries(jobs)) {
      if (!name.startsWith("stage-")) continue;
      const stage = job as {
        needs: string | string[];
        uses: string;
        with: Record<string, string>;
      };
      expect([stage.needs].flat()).toContain("plan");
      expect(stage.uses).toContain("reusable_npm-publish.yml");
      expect(stage.with["workspace-tools-source"]).toBe(
        "${{ inputs.workspace-tools-source }}",
      );
    }
  });
});

describe("release workflow Workspace Tools cache reuse", () => {
  const workflow = (name: string) =>
    parse(
      readFileSync(
        new URL("../../../.github/workflows/" + name + ".yml", import.meta.url),
        "utf8",
      ),
    );

  it("allows trusted scheduled finalization without broadening the ref boundary", () => {
    const action = parse(readFileSync(join(actionDir, "action.yml"), "utf8"));
    const policy = action.runs.steps.find(
      (step: { id?: string }) => step.id === "cache-key",
    ).env.CACHE_ALLOWED;
    expect(policy).toContain(
      "github.event_name == 'schedule' || (github.ref == ",
    );
    expect(policy).toContain(
      "github.ref == format('refs/heads/{0}', github.event.repository.default_branch) &&",
    );
    expect(policy).not.toContain("pull_request_target");
    const scheduled = workflow("rw_release-finalize-staged");
    expect(scheduled.on.schedule).not.toHaveLength(0);
  });

  it.each([
    "reusable_release-prepare-pr",
    "reusable_release-prepare-repository-pr",
    "reusable_release-approved",
    "reusable_release-drafter",
    "reusable_release-workspace-package",
    "reusable_release",
    "reusable_release-npm",
    "reusable_release-npm-prepare",
    "reusable_release-finalize-staged",
    "reusable_release-backfill-assets",
    "reusable_release-extension-assets",
    "reusable_release-reset",
    "reusable_release-restore",
    "reusable_release-delete-tag",
    "reusable_release-tag-move",
    "reusable_release-recovery-after-state",
    "reusable_release-recovery-snapshot",
    "reusable_vscode-publish",
    "reusable_browser-extension-publish",
  ])("%s shares the centralized setup action", (name) => {
    const jobs = Object.values(workflow(name).jobs) as {
      steps?: { uses?: string }[];
    }[];
    expect(
      jobs.some((job) =>
        job.steps?.some((step) =>
          step.uses?.endsWith("/setup-workspace-tools"),
        ),
      ),
    ).toBe(true);
  });
});
