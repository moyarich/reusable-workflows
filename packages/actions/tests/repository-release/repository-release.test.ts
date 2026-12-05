import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { spawnSync } from "node:child_process";

const read = (name: string) =>
  parse(
    readFileSync(
      new URL("../../../../.github/workflows/" + name, import.meta.url),
      "utf8",
    ),
  );
const shared = read("reusable_release.yml");
const repository = read("rw_release-repository.yml");
const preparation = read("rw_release-prepare-files-pr.yml");
const steps = shared.jobs.release.steps;
const step = (name: string) =>
  steps.find((s: { name?: string }) => s.name === name);

describe("repository release workflow contract", () => {
  it("separates automatic drafting from approved manual publication", () => {
    expect(repository.jobs.approve.environment).toBe("release");
    expect(repository.jobs.approve.if).toContain(
      "github.event_name == 'workflow_dispatch'",
    );
    expect(repository.jobs.publish.if).toContain(
      "github.event_name == 'workflow_dispatch'",
    );
    expect(repository.jobs.publish.if).toContain("!inputs.dry-run");
    expect(repository.jobs.draft.if).toContain(
      "needs.approve.result == 'success'",
    );
    expect(repository.jobs.draft.with["approved-changelog"]).toBe(true);
    expect(repository.jobs.publish.with).toMatchObject({
      "target-scope": "repository",
      "artifact-type": "none",
      "expected-branch": "main",
      "create-tag": true,
      draft: false,
    });
    expect(repository.jobs.publish.with["existing-draft-id"]).toBe(
      "${{ needs.draft.outputs.release-id }}",
    );
    expect(repository.jobs.publish.with["expected-draft-body"]).toBe(
      "${{ needs.draft.outputs.release-body }}",
    );
  });

  it("routes repository preparation without invoking the npm package planner", () => {
    expect(preparation.jobs.prepare.if).toContain(
      "inputs.target-scope == 'package'",
    );
    expect(preparation.jobs["prepare-repository"].if).toContain(
      "inputs.target-scope == 'repository'",
    );
  });

  it("validates branch, draft and marker before creating a tag", () => {
    const tag = steps.indexOf(step("Create immutable tag"));
    for (const name of [
      "Inspect release state",
      "Validate existing release identity marker",
    ]) {
      expect(steps.indexOf(step(name))).toBeGreaterThanOrEqual(0);
      expect(steps.indexOf(step(name))).toBeLessThan(tag);
    }
    for (const name of ["Inspect release state", "Ensure GitHub Release"]) {
      const guard = step(name);
      expect(guard.env.EXPECTED_BRANCH).toBe("${{ inputs.expected-branch }}");
      expect(guard.env.EXPECTED_DRAFT_BODY).toBe(
        "${{ inputs.expected-draft-body }}",
      );
      expect(guard.run).toContain("publication-guards.mjs draft");
      expect(guard.run).toContain("publication-guards.mjs branch");
    }
  });

  it.skipIf(process.platform === "win32")(
    "executes the shared identity guard against invalid release combinations",
    () => {
      const script = step("Validate release identity").run.replaceAll(
        "${{ inputs.update-major-tag }}",
        "false",
      );
      const validate = (overrides: Record<string, string>) =>
        spawnSync("bash", ["-c", script], {
          env: {
            ...process.env,
            TARGET_SCOPE: "repository",
            ARTIFACT_TYPE: "none",
            VERSION: "1.2.3",
            RELEASE_TAG: "v1.2.3",
            RELEASE_NAME: "Repository",
            CHANGELOG_FILE: "",
            RELEASE_NOTES: "Reviewed notes",
            EXISTING_DRAFT_ID: "123",
            EXPECTED_DRAFT_BODY: "Reviewed notes",
            EXPECTED_BRANCH: "main",
            CREATE_TAG: "true",
            DRAFT: "false",
            MAJOR_TAG: "",
            ...overrides,
          },
          encoding: "utf8",
        }).status;
      expect(validate({})).toBe(0);
      for (const overrides of [
        { ARTIFACT_TYPE: "npm" },
        { RELEASE_TAG: "package@1.2.3" },
        { EXISTING_DRAFT_ID: "" },
        { EXPECTED_DRAFT_BODY: "" },
        { EXPECTED_BRANCH: "" },
        { CREATE_TAG: "false" },
        { TARGET_SCOPE: "" },
      ])
        expect(validate(overrides as Record<string, string>)).toBe(1);
      expect(
        validate({
          TARGET_SCOPE: "package",
          ARTIFACT_TYPE: "npm",
          RELEASE_TAG: "package@1.2.3",
        }),
      ).toBe(0);
      expect(validate({ TARGET_SCOPE: "", ARTIFACT_TYPE: "" })).toBe(0);
    },
  );
});
