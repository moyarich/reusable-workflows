import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { runWorkspacePrepareRelease } from "../../src/prepare-release/workspace-prepare-release-operation.js";
import { formatWorkspacePrepareReleaseResult } from "../../src/prepare-release/workspace-prepare-release-output.js";

test("returns a preparation result without printing or writing output artifacts", async () => {
  const root = mkdtempSync(join(tmpdir(), "prepare-result-"));
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ name: "sample", version: "1.0.0" }),
    );
    const result = await runWorkspacePrepareRelease(
      {
        package: ".",
        versionMode: "package-json",
        versionBump: "patch",
        initialVersion: "0.1.0",
        exactVersion: "",
        changelogOutput: "file",
      },
      root,
    );
    expect(result.manifest.packages[0]).toMatchObject({
      name: "sample",
      version: "1.0.0",
    });
    expect(log).not.toHaveBeenCalled();
    expect(
      JSON.parse(formatWorkspacePrepareReleaseResult(result, "file")),
    ).toEqual(result.manifest);
    expect(
      JSON.parse(formatWorkspacePrepareReleaseResult(result, "json")),
    ).toEqual({ ...result.manifest, changelogs: [] });
    expect(formatWorkspacePrepareReleaseResult(result, "stdout")).toBe("");
  } finally {
    log.mockRestore();
    rmSync(root, { recursive: true, force: true });
  }
});
