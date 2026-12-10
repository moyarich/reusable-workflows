import { execFileSync } from "node:child_process";
import type { ReleaseCandidate } from "./find-canonical-release.js";
import { listGitHubReleases } from "./github-releases.js";
import {
  lookupGitHubTagRef,
  requireKnownGitHubTagRef,
  type GitHubTagRef,
} from "./github-tag-ref.js";
import { verifyRecoveryMutation } from "./recovery-mutation-guard.js";

export interface ReleaseTagMoveApi {
  git: (args: string[]) => string;
  releases: () => ReleaseCandidate[];
  ref: (tag: string) => GitHubTagRef;
}

export interface ReleaseTagMoveInput {
  tag: string;
  commit: string;
  dryRun: boolean;
  requireBranchHead: boolean;
}

export interface ReleaseTagMoveResult {
  previous: string;
  commit: string;
  dryRun: boolean;
}

/** Bind the Git and GitHub operations to the current checkout and repository. */
export function createReleaseTagMoveApi(repository: string): ReleaseTagMoveApi {
  return {
    git: (args) =>
      execFileSync("git", args, {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }).trim(),
    releases: () => listGitHubReleases(repository),
    ref: (tag) => lookupGitHubTagRef(repository, tag),
  };
}

/** Move a release tag using an exact remote ref lease and verified release ownership. */
export function executeReleaseTagMove(
  api: ReleaseTagMoveApi,
  input: ReleaseTagMoveInput,
): ReleaseTagMoveResult {
  const { tag, commit, dryRun, requireBranchHead } = input;
  if (!tag || !/^[a-f0-9]{40}$/i.test(commit))
    throw Error("An exact tag and full commit SHA are required");
  const ref = "refs/tags/" + tag;
  api.git(["check-ref-format", ref]);
  if (
    api.git(["rev-parse", "--verify", commit + "^{commit}"]) !==
    commit.toLowerCase()
  )
    throw Error("Requested object is not the exact commit");
  if (
    requireBranchHead &&
    api.git(["rev-parse", "HEAD"]) !== commit.toLowerCase()
  )
    throw Error("Target branch moved since resolution");
  const release = verifyRecoveryMutation(api.releases(), tag, {
    requireDraft: true,
  });
  const before = requireKnownGitHubTagRef(api.ref(tag));
  const expected = before.state === "present" ? before.sha : "";
  const previous = expected
    ? api.git(["rev-parse", "--verify", expected + "^{commit}"])
    : "";
  if (dryRun) return { previous, commit, dryRun };
  verifyRecoveryMutation(api.releases(), tag, {
    requireDraft: true,
    expectedId: String(release?.id ?? ""),
  });
  api.git([
    "push",
    "--force-with-lease=" + ref + ":" + expected,
    "origin",
    commit + ":" + ref,
  ]);
  const after = requireKnownGitHubTagRef(api.ref(tag));
  if (after.state !== "present" || after.sha !== commit.toLowerCase())
    throw Error("Tag movement was not confirmed");
  return { previous, commit, dryRun };
}
