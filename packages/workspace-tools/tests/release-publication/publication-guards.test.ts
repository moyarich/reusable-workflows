import { describe, expect, it } from "vitest";
import {
  verifyReviewedDraft,
  verifyReleaseBranch,
} from "../../src/release-publication/publication-guards.ts";
describe("publication guards", () => {
  const release = { id: 123, draft: true, body: "Reviewed notes\n" };
  it("accepts only the reviewed draft and permits trailing whitespace normalization", () => {
    expect(() =>
      verifyReviewedDraft(release, "123", "Reviewed notes"),
    ).not.toThrow();
    expect(() => verifyReviewedDraft(null, "123", "Reviewed notes")).toThrow();
    expect(() =>
      verifyReviewedDraft(
        { ...release, draft: false },
        "123",
        "Reviewed notes",
      ),
    ).toThrow();
    expect(() =>
      verifyReviewedDraft(release, "124", "Reviewed notes"),
    ).toThrow();
    expect(() =>
      verifyReviewedDraft(
        { ...release, body: "Changed" },
        "123",
        "Reviewed notes",
      ),
    ).toThrow();
    expect(() => verifyReviewedDraft(null, "", "")).not.toThrow();
  });
  it("rejects stale or invalid branch revisions", () => {
    const sha = "a".repeat(40);
    expect(() => verifyReleaseBranch(sha, sha)).not.toThrow();
    expect(() => verifyReleaseBranch(sha, "b".repeat(40))).toThrow();
    expect(() => verifyReleaseBranch("main", "main")).toThrow();
  });
});
