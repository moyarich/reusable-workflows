import { describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const workflow = readFileSync(
  new URL(
    "../../../../.github/workflows/reusable_release-drafter.yml",
    import.meta.url,
  ),
  "utf8",
);
const script = workflow
  .split("id: reviewed-notes")[1]
  ?.match(/node --input-type=module <<'NODE'\n([\s\S]*?)\n\s*NODE/)?.[1];

function review({
  previous = "Old notes\n",
  changelog = "## [0.2.0]\n\nNew notes\n",
  dryRun = false,
  id = "123",
  attempt = "1",
} = {}) {
  const root = mkdtempSync(join(tmpdir(), "approved-notes-"));
  try {
    execFileSync("git", ["init", "-q"], { cwd: root });
    execFileSync(
      "git",
      [
        "-c",
        "user.name=CI",
        "-c",
        "user.email=ci@example.com",
        "commit",
        "--allow-empty",
        "-qm",
        "initial",
      ],
      { cwd: root },
    );
    const file = (name) => join(root, name);
    writeFileSync(file("CHANGELOG.md"), changelog);
    writeFileSync(file("existing.md"), previous);
    writeFileSync(file("body.md"), "Reconciled draft\n");
    writeFileSync(file("output"), "");
    const result = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", script],
      {
        cwd: root,
        encoding: "utf8",
        env: {
          ...process.env,
          CHANGELOG_PATH: file("CHANGELOG.md"),
          BODY_FILE: file("body.md"),
          EXISTING_BODY_FILE: file("existing.md"),
          VERSION: "0.2.0",
          TARGET_KEY: "packages/example",
          PACKAGE_NAME: "@example/ui",
          RELEASE_TAG: "@example/ui@0.2.0",
          EXISTING_ID: id,
          EXISTING_URL: "https://example.com/release",
          DRY_RUN: String(dryRun),
          RUNNER_TEMP: root,
          GITHUB_OUTPUT: file("output"),
          GH_REPO: "example/project",
          GITHUB_RUN_ID: "42",
          GITHUB_RUN_ATTEMPT: attempt,
        },
      },
    );
    const archive = file("previous-release-notes/release-notes.md");
    return {
      result,
      body: readFileSync(file("body.md"), "utf8"),
      output: readFileSync(file("output"), "utf8"),
      archive: existsSync(archive) ? readFileSync(archive, "utf8") : undefined,
      metadata: existsSync(archive)
        ? JSON.parse(
            readFileSync(file("previous-release-notes/metadata.json"), "utf8"),
          )
        : undefined,
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

describe("approved release changelog synchronization", () => {
  it("archives the original body before replacing it and retains the release identity", () => {
    const previous = "Old notes\n\n- Manually edited item\n";
    const actual = review({ previous, attempt: "2" });
    expect(actual.result.status, actual.result.stderr).toBe(0);
    expect(actual.archive).toBe(previous);
    expect(actual.metadata).toMatchObject({
      package: "@example/ui",
      version: "0.2.0",
      tag: "@example/ui@0.2.0",
      releaseId: "123",
    });
    expect(actual.output).toMatch(/example-ui-0\.2\.0.*123.*attempt-2/);
    expect(actual.body.replace(/<!--[^]*?-->/g, "").trim()).toBe("New notes");
  });
  it("does not archive empty, equivalent, new or preview-only drafts", () => {
    for (const options of [
      { previous: "" },
      { previous: "<!-- release-draft-sync:target=old -->\n\nNew notes\n" },
      { id: "" },
      { dryRun: true },
    ]) {
      const actual = review(options);
      expect(actual.result.status, actual.result.stderr).toBe(0);
      expect(actual.archive).toBeUndefined();
      expect(actual.body.replace(/<!--[^]*?-->/g, "").trim()).toBe("New notes");
    }
  });
  it("leaves reconciliation intact without an exact nonempty release section", () => {
    for (const changelog of [
      "## [Unreleased]\n\nFuture notes",
      "## [0.2.0]\n\n## [0.1.0]\n\nOld release",
    ]) {
      const actual = review({ changelog });
      expect(actual.result.status, actual.result.stderr).toBe(0);
      expect(actual.body).toBe("Reconciled draft\n");
      expect(actual.archive).toBeUndefined();
    }
  });
  it("keeps fenced examples intact and rejects ambiguous version headings", () => {
    const fenced =
      "## [0.2.0]\n\n\x60\x60\x60md\n## [0.2.0]\n\x60\x60\x60\n\nNew notes\n## [0.1.0]\nOld release";
    const actual = review({ changelog: fenced });
    expect(actual.result.status, actual.result.stderr).toBe(0);
    expect(actual.body.replace(/<!--[^]*?-->/g, "").trim()).toBe(
      "\x60\x60\x60md\n## [0.2.0]\n\x60\x60\x60\n\nNew notes",
    );
    const duplicate = review({ changelog: "## [0.2.0]\nOne\n## [0.2.0]\nTwo" });
    expect(duplicate.result.status).not.toBe(0);
    expect(duplicate.archive).toBeUndefined();
    expect(duplicate.body).toBe("Reconciled draft\n");
  });
});
