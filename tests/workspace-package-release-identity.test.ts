import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(
  new URL(
    "../.github/workflows/reusable_release-workspace-package.yml",
    import.meta.url,
  ),
  "utf8",
);

describe("workspace package release identity", () => {
  it("derives both draft and manual matrix identities from the shared policy", () => {
    expect(workflow).toContain("ref: ${{ job.workflow_sha }}");
    expect(workflow).toContain("manifest.version, 'package-name'");
    expect(workflow).toContain('pkg.version, "package-name"');
    expect(workflow).toContain(
      "releaseTag: pkg.releaseTag || identity.tagName",
    );
    expect(workflow).toContain("release-name: ${{ matrix.releaseName }}");
    expect(workflow).toContain("release-tag: ${{ matrix.releaseTag }}");
    expect(workflow).toContain("TAG: ${{ matrix.releaseTag }}");
    expect(workflow).not.toContain("matrix.releaseTag || format");
  });
});
