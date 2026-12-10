import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(
  new URL(
    "../.github/workflows/reusable_release-workspace-package.yml",
    import.meta.url,
  ),
  "utf8",
);

const action = (name: string) =>
  readFileSync(
    new URL("../packages/actions/actions/" + name + "/run.sh", import.meta.url),
    "utf8",
  );
const draft = action(
  "release-workspace-package-select-existing-package-drafts",
);
const manual = action(
  "release-workspace-package-prepare-versions-manifests-and-lockfile",
);

describe("workspace package release identity", () => {
  it("derives both draft and manual matrix identities from the shared policy", () => {
    expect(workflow).toContain("ref: ${{ job.workflow_sha }}");
    expect(draft).toContain("manifest.version, 'package-name'");
    expect(manual).toContain('pkg.version, "package-name"');
    expect(manual).toContain("releaseTag: pkg.releaseTag || identity.tagName");
    expect(workflow).toContain("release-name: ${{ matrix.releaseName }}");
    expect(workflow).toContain("release-tag: ${{ matrix.releaseTag }}");
    expect(workflow).toContain("TAG: ${{ matrix.releaseTag }}");
    expect(workflow).not.toContain("matrix.releaseTag || format");
  });
});
