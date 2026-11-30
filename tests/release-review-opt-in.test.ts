import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = (name: string) =>
  readFileSync(
    new URL(`../.github/workflows/${name}.yml`, import.meta.url),
    "utf8",
  );

describe("release review opt-in", () => {
  it("defaults to skipping unchanged preparations and preserves dry runs", () => {
    const reusable = workflow("reusable_release-prepare-pr");
    expect(reusable).toMatch(
      /create-pr-without-version-changes:[\s\S]*?type: boolean\s+default: false/,
    );
    expect(reusable).toContain(
      'if git diff --cached --quiet && [[ "$CREATE_PR_WITHOUT_VERSION_CHANGES" != true ]]; then',
    );
    expect(reusable).toContain("if: ${{ !inputs.dry-run }}");
  });

  it("stages a real review marker without changing package selection", () => {
    const reusable = workflow("reusable_release-prepare-pr");
    expect(reusable).toContain("git add -- .github/release-review.md");
    expect(reusable).toContain("$GITHUB_RUN_ID");
    expect(reusable).toContain("$GITHUB_RUN_ATTEMPT");
    expect(reusable).toContain("Prepared at: %s");
    expect(reusable).toContain("date -u");
    expect(reusable).toContain("<!-- release-preparation:start -->");
    expect(reusable).toContain("JSON.stringify(selection, null, 2)");
  });

  it("passes the opt-in through the local caller", () => {
    const caller = workflow("release-create-pr");
    expect(caller).toMatch(
      /create-pr-without-version-changes:[\s\S]*?type: boolean\s+default: false/,
    );
    expect(caller).toContain(
      "create-pr-without-version-changes: ${{ inputs.create-pr-without-version-changes }}",
    );
  });
});
