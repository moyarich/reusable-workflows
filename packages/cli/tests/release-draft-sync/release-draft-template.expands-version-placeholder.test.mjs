import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const workflow = readFileSync(
  new URL(
    "../../../../.github/workflows/reusable_release-drafter.yml",
    import.meta.url,
  ),
  "utf8",
);

describe("release draft version substitution", () => {
  it("supports canonical and legacy release-name version placeholders", () => {
    expect(workflow).toContain('.replaceAll("{{VERSION}}", versionToken)');
    expect(workflow).toContain(
      '.replaceAll("$RESOLVED_VERSION", versionToken)',
    );
  });

  it("keeps generated package release notes free of install instructions", () => {
    const template = readFileSync(
      new URL(
        "../../../../.github/release-drafter-template.yml",
        import.meta.url,
      ),
      "utf8",
    );
    expect(template).toContain("## Release notes");
    expect(template).not.toMatch(/INSTALL_SECTION|## Install|npm install/);
    expect(workflow).not.toMatch(/INSTALL_SECTION|installSection/);
  });
});
