import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const read = (name: string) =>
  parse(
    readFileSync(
      new URL("../../../../.github/workflows/" + name, import.meta.url),
      "utf8",
    ),
  );
const action = (name: string) =>
  readFileSync(
    new URL("../../actions/release-" + name + "/run.sh", import.meta.url),
    "utf8",
  );
const shared = read("reusable_release.yml");
const repository = read("rw_release-repository.yml");
const preparation = read("rw_release-prepare-pr.yml");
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
    expect(preparation.name).toBe("Release / Prepare PR");
    for (const obsolete of [
      "rw_release-prepare-files-pr.yml",
      "rw_release-prepare-repository-pr.yml",
    ]) {
      expect(
        existsSync(
          new URL("../../../../.github/workflows/" + obsolete, import.meta.url),
        ),
      ).toBe(false);
    }
    expect(
      preparation.on.workflow_dispatch.inputs["target-scope"].options,
    ).toEqual(["package", "repository"]);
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
      expect(guard.with["expected-branch"]).toBe(
        "${{ inputs.expected-branch }}",
      );
      expect(guard.with["expected-draft-body"]).toBe(
        "${{ inputs.expected-draft-body }}",
      );
      if (name === "Inspect release state") {
        expect(action("inspect-release-state")).toContain(
          "workspace-tools publication-guards draft",
        );
        expect(action("inspect-release-state")).toContain(
          "workspace-tools publication-guards branch",
        );
      } else {
        expect(action("ensure-github-release")).toContain(
          "workspace-tools release-record",
        );
      }
    }
  });

  it("uses the version-matched shared input guard before resolving release content", () => {
    expect(action("validate-release-identity")).toContain(
      "workspace-tools publication-guards inputs",
    );
    expect(
      steps.indexOf(step("Checkout version-matched reusable workflow actions")),
    ).toBeLessThan(steps.indexOf(step("Validate release identity")));
    expect(step("Validate release identity").with["update-major-tag"]).toBe(
      "${{ inputs.update-major-tag }}",
    );
  });
});
