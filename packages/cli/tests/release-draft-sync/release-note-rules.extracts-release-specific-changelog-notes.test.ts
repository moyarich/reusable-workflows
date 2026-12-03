import { describe, expect, it } from "vitest";
import { changelogSection } from "../../src/release-draft-sync/release-note-rules.ts";
describe("pure release-note rules", () => {
  it("extracts release-specific changelog notes", () => {
    const markdown =
      "# Changelog\n\n## [1.2.3]\n\n- Fixed release metadata\n\n## [1.2.2]\n\n- Old notes";
    expect(changelogSection(markdown, "1.2.3")).toBe(
      "- Fixed release metadata",
    );
    expect(changelogSection(markdown, "9.0.0")).toBe("");
  });
});

describe("Keep a Changelog unreleased notes", () => {
  const markdown =
    "# Changelog\n\n## [Unreleased]\n\n### Fixed\n\n- Upcoming fix\n\n## [0.1.0] - 2026-11-30\n\n- Initial feature\n\n[Unreleased]: https://example.com/compare\n[0.1.0]: https://example.com/release";

  it("uses unreleased notes only for a newer stable version", () => {
    expect(changelogSection(markdown, "0.1.1")).toBe(
      "### Fixed\n\n- Upcoming fix",
    );
    expect(changelogSection(markdown, "0.0.9")).toBe("");
    expect(changelogSection(markdown, "0.1.0")).toBe("- Initial feature");
    expect(changelogSection(markdown, "0.1.1-beta.1")).toBe("");
  });

  it("handles first releases and empty unreleased sections", () => {
    expect(
      changelogSection("## [Unreleased]\n\n- First feature", "0.1.0"),
    ).toBe("- First feature");
    expect(
      changelogSection("## [Unreleased]\n\n## [0.1.0]\n- Old", "0.1.1"),
    ).toBe("");
  });
});
