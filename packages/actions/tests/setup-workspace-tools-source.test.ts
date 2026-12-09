import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const script = fileURLToPath(
  new URL("../actions/setup-workspace-tools/resolve-source.sh", import.meta.url),
);

test.each([
  ["checkout:current", "current", ""],
  ["registry:npm:latest", "registry", "latest"],
  ["registry:npm:0.3.0", "registry", "0.3.0"],
  ["checkout:upstream;branch:main", "upstream", "refs/heads/main"],
  ["checkout:upstream;tag:v1.0.0", "upstream", "refs/tags/v1.0.0"],
  ["checkout:upstream;sha:" + "a".repeat(40), "upstream", "a".repeat(40)],
])("resolves installation source %s", (source, mode, value) => {
  const root = mkdtempSync(join(tmpdir(), "workspace-tools-source-"));
  try {
    const output = join(root, "output");
    const result = spawnSync("bash", [script], {
      env: { ...process.env, SOURCE: source, GITHUB_OUTPUT: output },
      encoding: "utf8",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(output, "utf8")).toBe(
      `mode=${mode}\nvalue=${value}\n`,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test.each([
  "",
  "registry:npm:",
  "registry:npm:^1.0.0",
  "registry:npm:next",
  "checkout:upstream;branch:../bad",
  "checkout:upstream;sha:abc",
  "checkout:else",
])("rejects invalid installation source %s", (source) => {
  const result = spawnSync("bash", [script], {
    env: { ...process.env, SOURCE: source },
    encoding: "utf8",
  });
  expect(result.status).toBe(1);
});
