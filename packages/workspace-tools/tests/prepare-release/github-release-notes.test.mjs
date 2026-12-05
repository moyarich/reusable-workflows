import { expect, test } from "vitest";
import { draftNotes } from "../../src/prepare-release/github-release-notes.mjs";

test("legacy installation instructions do not discard subsequent release notes", () => {
  const notes = [
    "## Release notes",
    "- Preserve the original fix.",
    "## Install",
    "```sh",
    "npm install @example/pkg@0.2.1",
    "### A heading inside the install example",
    "```",
    "### Fixed",
    "- Keep the fix after the legacy install section.",
  ].join("\n");

  expect(draftNotes(notes)).toBe(
    "### Changed\n\n- Preserve the original fix.\n\n" +
      "### Fixed\n\n- Keep the fix after the legacy install section.",
  );
});
