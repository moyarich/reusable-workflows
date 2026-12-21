import { expect, test, vi } from "vitest";
import { executeReleaseTagOperation } from "../../src/release-finalize/release-tag-operation.js";
import type { ReleaseTagMoveApi } from "../../src/release-finalize/release-tag-move.js";

const sha = "a".repeat(40);
const other = "b".repeat(40);
const refName = "refs/tags/v1.2.3";
function gitWithRemote(remoteSha = sha) {
  return vi.fn((args: string[]) => {
    if (args[0] === "rev-parse") return sha;
    if (args[0] === "ls-remote") return remoteSha + "\t" + refName;
    return "";
  });
}

test("creates a tag using an empty lease and confirms the Git remote even when API reads are stale", () => {
  const git = gitWithRemote();
  const ref = vi
    .fn<ReleaseTagMoveApi["ref"]>()
    .mockReturnValue({ state: "absent" });
  executeReleaseTagOperation(
    { git, ref, releases: () => [] },
    "create",
    "v1.2.3",
  );
  expect(git).toHaveBeenCalledWith([
    "push",
    "--force-with-lease=" + refName + ":",
    "origin",
    sha + ":" + refName,
  ]);
  expect(git).toHaveBeenCalledWith(["ls-remote", "--refs", "origin", refName]);
  expect(ref).toHaveBeenCalledTimes(1);
});

test("resumes creation when the release tag already targets HEAD", () => {
  const git = gitWithRemote();
  executeReleaseTagOperation(
    { git, ref: () => ({ state: "present", sha }), releases: () => [] },
    "create",
    "v1.2.3",
  );
  expect(git).not.toHaveBeenCalledWith(expect.arrayContaining(["push"]));
  expect(git).toHaveBeenCalledWith(["ls-remote", "--refs", "origin", refName]);
});

test("rejects a conflicting release tag without pushing", () => {
  const git = gitWithRemote(other);
  expect(() =>
    executeReleaseTagOperation(
      {
        git,
        ref: () => ({ state: "present", sha: other }),
        releases: () => [],
      },
      "create",
      "v1.2.3",
    ),
  ).toThrow("Release tag already exists");
  expect(git.mock.calls.some(([args]) => args[0] === "push")).toBe(false);
});

test("rejects a push when the remote tag does not match HEAD", () => {
  const git = gitWithRemote(other);
  expect(() =>
    executeReleaseTagOperation(
      { git, ref: () => ({ state: "absent" }), releases: () => [] },
      "create",
      "v1.2.3",
    ),
  ).toThrow("Release tag mutation not confirmed");
});

test("blocks a major tag mutation owned by an immutable release", () => {
  const git = gitWithRemote();
  expect(() =>
    executeReleaseTagOperation(
      {
        git,
        ref: () => ({ state: "present", sha }),
        releases: () => [
          { id: 1, tag_name: "v1", draft: false, immutable: true },
        ],
      },
      "move-major",
      "v1",
    ),
  ).toThrow("Release is immutable");
  expect(git.mock.calls.some(([args]) => args[0] === "push")).toBe(false);
});
