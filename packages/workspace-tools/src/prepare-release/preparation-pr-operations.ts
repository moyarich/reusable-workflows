import { createGitCommand } from "../git/command.js";
import { executeGitHubCommand } from "../github-api/transport.js";

export type PreparationCommand = (file: string, args: string[]) => string;

function requirePreparationBranch(branch: string) {
  if (!/^release\/(?:repository|prepare)-[0-9]+$/.test(branch))
    throw Error("Invalid preparation branch");
}

/** Configure the bot identity and create a release preparation branch. */
export function createPreparationBranch(
  run: PreparationCommand,
  branch: string,
): void {
  requirePreparationBranch(branch);
  run("git", ["config", "user.name", "github-actions[bot]"]);
  run("git", [
    "config",
    "user.email",
    "41898282+github-actions[bot]@users.noreply.github.com",
  ]);
  run("git", ["switch", "-c", branch]);
}

/** Commit staged changes and push without embedding credentials in URLs. */
export function pushPreparationBranch(
  run: PreparationCommand,
  branch: string,
  message: string,
): void {
  requirePreparationBranch(branch);
  if (run("git", ["branch", "--show-current"]).trim() !== branch)
    throw Error("Unexpected preparation branch");
  run("git", ["diff", "--cached", "--check"]);
  run("git", ["commit", "-m", message]);
  run("gh", ["auth", "setup-git"]);
  run("git", ["push", "origin", "HEAD:refs/heads/" + branch]);
}

/** Open a review PR using its caller-supplied selection and review content. */
export function createPreparationPullRequest(
  run: PreparationCommand,
  options: {
    repository: string;
    base: string;
    branch: string;
    title: string;
    body: string;
  },
): string {
  requirePreparationBranch(options.branch);
  if (
    !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(options.repository) ||
    !options.base ||
    !options.title ||
    !options.body
  )
    throw Error("Invalid preparation PR identity");
  return run("gh", [
    "pr",
    "create",
    "--repo",
    options.repository,
    "--base",
    options.base,
    "--head",
    options.branch,
    "--title",
    options.title,
    "--body",
    options.body,
  ]).trim();
}

/** Run Git and GitHub CLI operations with inherited authentication. */
export function runPreparationCommand(file: string, args: string[]): string {
  if (file === "git") return createGitCommand(undefined, false)(args);
  if (file === "gh") return executeGitHubCommand(args);
  throw Error("Unsupported preparation command");
}
