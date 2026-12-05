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

/** Open a review PR for root version changes, without publishing a release. */
export function openRepositoryPreparationPr(
  options: { repository: string; runId: string; version: string },
  run: PreparationCommand,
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
  if (!changed) return { status: "unchanged" };
  const files = run("git", ["diff", "--name-only", "HEAD"])
    .trim()
    .split(/\r?\n/);
  if (
    files.some((file) => !["package.json", "package-lock.json"].includes(file))
  )
    throw Error("Unexpected repository preparation changes");
  const branch = "release/repository-" + runId;
  const title = "release: prepare repository v" + version;
  createPreparationBranch(run, branch);
  run("git", ["add", "--", "package.json", "package-lock.json"]);
  pushPreparationBranch(run, branch, title);
  const url = createPreparationPullRequest(run, {
    repository,
    base: "main",
    branch,
    title,
    body: "Repository scope; no package archive or npm publication. Review root version and changelog before dispatching Release / Repository at the verified merge revision.",
  });
  return { status: "opened", url };
}
