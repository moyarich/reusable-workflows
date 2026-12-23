import {
  createPreparationBranch,
  pushPreparationBranch,
  createPreparationPullRequest,
  type PreparationCommand,
} from "./preparation-pr-operations.ts";
export { runPreparationCommand } from "./preparation-pr-operations.ts";
export type { PreparationCommand } from "./preparation-pr-operations.ts";
import { verifyRepositoryRevision } from "./repository-release-routing.ts";
import semver from "semver";
import { mkdirSync, writeFileSync } from "node:fs";

/** Open a review PR for root version changes, without publishing a release. */
export function openRepositoryPreparationPr(
  options: {
    repository: string;
    runId: string;
    version: string;
    forcePr?: boolean;
  },
  run: PreparationCommand,
  writeMarker: (version: string, runId: string) => void = (version, runId) => {
    mkdirSync(".github", { recursive: true });
    writeFileSync(
      ".github/release-review.md",
      `# Repository release review\n\nVersion: ${version}\nPreparation run: ${runId}\n`,
    );
  },
): { status: "unchanged" | "opened"; url?: string } {
  const { repository, runId, version } = options;
  if (
    !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) ||
    !/^\d+$/.test(runId) ||
    semver.valid(version) !== version ||
    semver.prerelease(version)
  )
    throw Error("Invalid repository preparation identity");
  const sha = run("git", ["rev-parse", "HEAD"]).trim();
  const live = run("gh", [
    "api",
    "repos/" + repository + "/git/ref/heads/main",
    "--jq",
    ".object.sha",
  ]).trim();
  verifyRepositoryRevision(sha, sha, "refs/heads/main", live);
  const changed = run("git", [
    "status",
    "--porcelain",
    "--untracked-files=no",
  ]).trim();
  if (!changed && !options.forcePr) return { status: "unchanged" };
  const files = changed
    ? run("git", ["diff", "--name-only", "HEAD"]).trim().split(/\r?\n/)
    : [];
  if (
    files.some((file) => !["package.json", "package-lock.json"].includes(file))
  )
    throw Error("Unexpected repository preparation changes");
  const branch = "release/repository-" + runId;
  const title = "release: prepare repository v" + version;
  createPreparationBranch(run, branch);
  if (changed) {
    run("git", ["add", "--", "package.json", "package-lock.json"]);
  } else {
    writeMarker(version, runId);
    run("git", ["add", "--", ".github/release-review.md"]);
  }
  pushPreparationBranch(run, branch, title);
  const url = createPreparationPullRequest(run, {
    repository,
    base: "main",
    branch,
    title,
    body: [
      "## Repository release preparation",
      "",
      "Repository scope; this PR does not publish packages, create archives, or publish a release.",
      "",
      "### Release readiness checklist",
      "",
      "- [ ] Verify the proposed root version is correct, stable, and not already released.",
      "- [ ] Review root package.json and package-lock.json changes for accuracy.",
      "- [ ] Confirm the root CHANGELOG.md includes complete, reviewed notes for the prepared version.",
      "- [ ] Verify all required CI checks and repository tests pass.",
      "- [ ] Check that any existing release/tag or artifacts for this version are safe to retain or have been reset before producing new assets.",
      "- [ ] After merging, dispatch Release / Repository against the verified merge commit, not an older workflow run.",
      "",
      "Merge only after the applicable checks are complete.",
    ].join("\\n"),
  });
  return { status: "opened", url };
}
