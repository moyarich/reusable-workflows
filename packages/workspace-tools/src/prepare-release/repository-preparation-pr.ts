import { execFileSync } from "node:child_process";
import { verifyRepositoryRevision } from "./repository-release-routing.ts";
import semver from "semver";

export type PreparationCommand = (file: string, args: string[]) => string;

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
  run("git", ["config", "user.name", "github-actions[bot]"]);
  run("git", [
    "config",
    "user.email",
    "41898282+github-actions[bot]@users.noreply.github.com",
  ]);
  run("git", ["switch", "-c", branch]);
  run("git", ["add", "--", "package.json", "package-lock.json"]);
  run("git", ["diff", "--cached", "--check"]);
  run("git", ["commit", "-m", title]);
  run("gh", ["auth", "setup-git"]);
  run("git", ["push", "origin", "HEAD:refs/heads/" + branch]);
  const url = run("gh", [
    "pr",
    "create",
    "--repo",
    repository,
    "--base",
    "main",
    "--head",
    branch,
    "--title",
    title,
    "--body",
    "Repository scope; no package archive or npm publication. Review root version and changelog before dispatching Release / Repository at the verified merge revision.",
  ]).trim();
  return { status: "opened", url };
}

/** Run Git and GitHub CLI operations without placing credentials in command arguments. */
export function runPreparationCommand(file: string, args: string[]): string {
  return execFileSync(file, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
}
