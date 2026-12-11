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
        /^concurrency:\n(?:  #.*\n)*  group: workspace-release-preparation-\$\{\{ github\.repository \}\}\n  cancel-in-progress: false\n  queue: max\n/m,
      );
    }
  });
});
