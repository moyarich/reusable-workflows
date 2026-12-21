import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../", import.meta.url));
const workflow = parse(
  readFileSync(
    join(root, ".github/workflows/reusable_release-approved.yml"),
    "utf8",
  ),
);
const script = workflow.jobs.plan.steps
  .find((step: { id?: string }) => step.id === "pending")
  .run.replace(
    ".github/reusable-workflows-runtime/actions/release/read-release-api.sh",
    "actions/release/read-release-api.sh",
  );
const sha = "a".repeat(40);
const packages = ["a", "b"].map((name) => ({
  name,
  directory: "packages/" + name,
  identity: { tagName: name + "@1.0.0", releaseName: name + " v1.0.0" },
}));
const matrix = { include: packages };
const draft = (pkg: (typeof packages)[number]) => ({
  draft: true,
  tag_name: pkg.identity.tagName,
  name: pkg.identity.releaseName,
  target_commitish: sha,
  body: [
    "<!-- release-draft-sync:target=" + pkg.directory + " -->",
    "<!-- release-draft-sync:seed-sha=" + sha + " source=changelog -->",
    "Reviewed notes",
  ].join("\n\n"),
});

function run(releases: unknown, event = "push", dryRun = false) {
  const temp = mkdtempSync(join(tmpdir(), "approved-drafts-"));
  try {
    const output = join(temp, "output");
    const summary = join(temp, "summary");
    // Use the actual workflow shell block and mock only read-only GH API calls.
    const gh = join(temp, "gh");
    writeFileSync(gh, '#!/usr/bin/env bash\nprintf "%s\\n" "$RELEASES"\n', {
      mode: 0o755,
    });
    execFileSync("bash", ["-c", script], {
      cwd: root,
      env: {
        ...process.env,
        PATH: temp + ":" + process.env.PATH,
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: summary,
        MATRIX: JSON.stringify(matrix),
        APPROVED_SHA: sha,
        RELEASES: JSON.stringify(releases),
        DRY_RUN: String(dryRun),
        EVENT_NAME: event,
        GH_REPO: "example/repo",
      },
      stdio: "pipe",
    });
    const lines = readFileSync(output, "utf8").trim().split("\n");
    return Object.fromEntries(
      lines.map((line) => {
        const i = line.indexOf("=");
        return [line.slice(0, i), line.slice(i + 1)];
      }),
    );
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

describe("approved draft replay", () => {
  it("skips exact existing reviewed drafts across paginated API results", () => {
    const result = run(
      [[draft(packages[0])], [draft(packages[1])]],
      "pull_request",
    );
    expect(JSON.parse(result.matrix).include).toEqual([]);
    expect(result["has-packages"]).toBe("false");
    expect(workflow.jobs.draft.if).toContain(
      "needs.plan.outputs.has-packages == 'true'",
    );
  });

  it("resumes only unfinished packages", () => {
    const result = run([[draft(packages[0])]]);
    expect(JSON.parse(result.matrix).include).toEqual([packages[1]]);
    expect(result["has-packages"]).toBe("true");
  });

  it.each([
    { target_commitish: "b".repeat(40) },
    { draft: false },
    { name: "different name" },
    { body: "ordinary automatic notes" },
  ])("does not skip a nonmatching release (%j)", (change) => {
    expect(
      JSON.parse(run([[{ ...draft(packages[0]), ...change }]]).matrix),
    ).toEqual(matrix);
  });

  it("does not hide duplicate release identities or suppress explicit replays and previews", () => {
    const completed = draft(packages[0]);
    expect(JSON.parse(run([[completed, completed]]).matrix)).toEqual(matrix);
    expect(JSON.parse(run([[completed]], "workflow_dispatch").matrix)).toEqual(
      matrix,
    );
    expect(JSON.parse(run([[completed]], "push", true).matrix)).toEqual(matrix);
  });
});
