import { expect, test } from "vitest";
import {
  renderStagedBackfillReport,
  renderStagedReleaseEntry,
} from "../../src/release-finalize/staged-release-report.js";

test("escapes untrusted staged release and registry labels", () => {
  const report = renderStagedReleaseEntry({
    id: 1,
    label: "pkg\n<script>",
    status: "blocked",
    url: "javascript:alert(1)",
    registryRows: [["npm|other", "unknown"]],
  });
  expect(report).toBe(
    "- pkg &#60;script&#62; (#1): blocked\n  - npm&#124;other: unknown",
  );
});
test("renders an empty metadata recovery inventory", () => {
  expect(renderStagedBackfillReport([])).toBe(
    "## Staged release metadata recovery\n\nNo drafts found.\n",
  );
});
