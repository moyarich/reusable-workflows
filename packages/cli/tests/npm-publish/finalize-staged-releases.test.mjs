import { test, expect } from "vitest";
import {
  finalizeReceipt,
  validateReceipt,
} from "../../../../scripts/finalize-staged-releases.mjs";

const receipt = {
  schemaVersion: 1,
  repository: "example/repo",
  runId: "1",
  releaseId: "2",
  tag: "@example/pkg@0.2.0",
  name: "Package v0.2.0",
  commit: "a".repeat(40),
  package: "@example/pkg",
  version: "0.2.0",
  targets: [
    {
      alias: "npm",
      url: "https://registry.npmjs.org",
      tokenSource: "npm-token",
    },
    {
      alias: "github",
      url: "https://npm.pkg.github.com",
      tokenSource: "github-token",
      publishGithubRelease: true,
    },
  ],
};
test("only publishes the existing release after all registries confirm", async () => {
  let count = 0;
  const api = {
    release: async () => ({
      draft: true,
      tag_name: receipt.tag,
      name: receipt.name,
    }),
    commit: async () => receipt.commit,
    publish: async (id) => {
      expect(id).toBe("2");
      count++;
    },
  };
  expect(
    await finalizeReceipt(
      receipt,
      api,
      async (_, t) => t.alias === "github",
      false,
    ),
  ).toBe("awaiting registry publication");
  expect(await finalizeReceipt(receipt, api, async () => true, true)).toBe(
    "ready (preview)",
  );
  expect(count).toBe(0);
  expect(await finalizeReceipt(receipt, api, async () => true, false)).toBe(
    "published",
  );
  expect(count).toBe(1);
  await expect(
    finalizeReceipt(
      receipt,
      { ...api, commit: async () => "changed" },
      async () => true,
      false,
    ),
  ).rejects.toThrow();
});
test("rejects mismatched receipts and unsafe credential destinations", () => {
  expect(validateReceipt(receipt, "example/repo", 1)).toBe(receipt);
  expect(() => validateReceipt(receipt, "other/repo", 1)).toThrow();
  expect(() =>
    validateReceipt(
      {
        ...receipt,
        targets: [{ ...receipt.targets[1], url: "https://example.org" }],
      },
      "example/repo",
      1,
    ),
  ).toThrow();
});
