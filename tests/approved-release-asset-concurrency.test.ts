import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("approved release and asset preparation concurrency", () => {
  it("queues both complete workflows under the same repository lock", () => {
    for (const name of [
      "reusable_release-approved.yml",
      "reusable_release-workspace-package.yml",
    ]) {
      const workflow = readFileSync(
        new URL("../.github/workflows/" + name, import.meta.url),
        "utf8",
      );
      expect(workflow).toMatch(
        /^concurrency:\n(?: {2}#.*\n)* {2}group: workspace-release-preparation-\$\{\{ github\.repository \}\}\n {2}cancel-in-progress: false\n {2}queue: max\n/m,
      );
    }
  });
});
