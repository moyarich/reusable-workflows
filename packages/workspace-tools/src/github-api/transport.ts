import { execFileSync } from "node:child_process";

/** Execute GitHub CLI API requests with bounded output and captured diagnostics. */
export function executeGitHubApi(args: string[]): string {
  if (args[0] !== "api") throw Error("Expected a GitHub API command");
  return execFileSync("gh", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** Build a repository API root from a validated owner and repository name. */
export function githubRepositoryPath(repository: string): string {
  if (
    !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) ||
    repository.split("/").some((part) => part === "." || part === "..")
  )
    throw Error("Invalid GitHub repository");
  return "repos/" + repository;
}
