import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const helper = fileURLToPath(
  new URL("../../actions/release/read-release-api.sh", import.meta.url),
);

function run(script) {
  return spawnSync(
    "bash",
    ["-c", 'set -euo pipefail; source "$1"; ' + script, "bash", helper],
    {
      encoding: "utf8",
    },
  );
}

describe("release read diagnostics", () => {
  it("bounds failed reads and preserves successful JSON output", () => {
    const result = run(
      "sleep() { :; }; gh() { return 134; }; read_release_api releases",
    );
    expect(result.status).toBe(134);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("attempt 2/3");
    expect(result.stderr).toContain(
      "::error::Release API read failed after 3 attempts (gh exit 134)",
    );
    const success = run('gh() { echo "[]"; }; read_release_api releases');
    expect(success.status).toBe(0);
    expect(success.stdout.trim()).toBe("[]");
  });

  it("reports a failed canonical lookup without treating it as an absent release", () => {
    const result = run(
      "workspace-tools() { return 134; }; read_canonical_release tag",
    );
    expect(result.status).toBe(134);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "::error::Canonical release lookup failed (workspace-tools exit 134)",
    );
  });
});
