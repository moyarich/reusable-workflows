import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

function render(
  workflow: string,
  delimiter: string,
  executable: string,
  args: string[],
  env: Record<string, string>,
) {
  const actions: Record<string, string> = {
    reusable_discover_packages: "discover-packages",
    reusable_release_select_packages:
      "release-select-packages-select-affected-packages",
  };
  const action = actions[workflow.replaceAll("-", "_")];
  const source = readFileSync(
    new URL(
      action
        ? "../packages/actions/actions/" + action + "/run.sh"
        : "../.github/workflows/" + workflow + ".yml",
      import.meta.url,
    ),
    "utf8",
  );
  const start = source.indexOf("<<'" + delimiter + "'\n");
  expect(start).toBeGreaterThan(-1);
  const body = source
    .slice(start)
    .split("\n")
    .slice(1)
    .map((line) => (action ? line : line.slice(10)))
    .join("\n")
    .split("\n" + delimiter + "\n")[0];
  const directory = mkdtempSync(join(tmpdir(), "workflow-summary-"));
  const file = join(directory, "summary.md");
  try {
    execFileSync(executable, args, {
      input: body,
      env: { ...process.env, ...env, GITHUB_STEP_SUMMARY: file },
      stdio: ["pipe", "pipe", "pipe"],
    });
    return readFileSync(file, "utf8");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const discovery = (report: unknown) =>
  render("reusable_discover-packages", "PY", "python3", ["-"], {
    REPORT_JSON: JSON.stringify(report),
    SCAN_DIRECTORY: "packages",
    DISCOVERY_MODE: "true",
    INCLUDE_ROOT: "true",
    INCLUDE_PRIVATE: "false",
    REQUIRE_CONFIG: "true",
    REQUIRE_TEST: "false",
    REQUIRE_BUILD: "true",
  });

it("renders discovery results with versions and concise exclusion reasons", () => {
  const summary = discovery({
    included: [
      {
        name: "@example/core",
        directory: ".",
        version: "1.2.3",
        access: "public",
        publishable: true,
        hasPublishConfig: true,
        hasBuild: true,
      },
    ],
    filtered: [
      {
        package: { name: "app|private", directory: "apps/demo", private: true },
        reasons: ["verbose guidance"],
      },
    ],
    total: 2,
  });
  expect(summary).toContain("1 included · 1 excluded · 2 discovered");
  expect(summary).toContain("Root: requested");
  expect(summary).toContain(
    "| @example/core | 1.2.3 | package.json | public | Yes | build |",
  );
  expect(summary).toContain("app&#124;private");
  expect(summary).toContain("Private; No publishConfig; No build script");
  expect(summary).not.toContain("verbose guidance");
});

it("distinguishes empty discovery from a filtered result", () => {
  expect(discovery({ included: [], filtered: [], total: 0 })).toContain(
    "No package manifests discovered",
  );
  expect(
    discovery({
      included: [],
      filtered: [
        { package: { name: "app", directory: "apps/demo", private: true } },
      ],
      total: 1,
    }),
  ).toContain("No packages matched");
});

it("keeps false and zero dispatch inputs while hiding secrets and empty values", () => {
  const summary = render(
    "reusable_dispatch-input-summary",
    "NODE",
    "node",
    ["--input-type=module"],
    {
      PARAMETERS_JSON: JSON.stringify({
        "dry-run": false,
        count: 0,
        token: "hidden-secret",
        excluded: "hidden-exclusion",
        empty: "",
      }),
      EXCLUDE_INPUTS: '["excluded"]',
      SUMMARY_HEADING: "Inputs",
    },
  );
  expect(summary).toContain("| dry-run | false |");
  expect(summary).toContain("| count | 0 |");
  expect(summary).not.toMatch(/hidden-secret|hidden-exclusion|\| empty \|/);
});

it("renders selected packages without raw JSON", () => {
  const selected = {
    name: "core",
    version: "1.0.0",
    directory: "packages/core",
  };
  const summary = render(
    "reusable_release-select-packages",
    "NODE",
    "node",
    ["--input-type=module"],
    {
      CANDIDATES: JSON.stringify([selected, { name: "other" }]),
      SELECTED: JSON.stringify([selected]),
      EVENT_NAME: "workflow_dispatch",
      INPUT_PACKAGE: "all",
      CHANGED_PACKAGES_ONLY: "true",
      VERSION_MODE: "auto",
    },
  );
  expect(summary).toContain("1 of 2 candidates selected");
  expect(summary).toContain("| core | 1.0.0 | packages/core |");
  expect(summary).toContain("Not selected (1)");
  expect(summary).not.toContain('"name"');
});
