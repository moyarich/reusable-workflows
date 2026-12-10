import { executeGitHubApi, githubRepositoryPath } from "../github-api/transport.js";
import type { GitHubReleaseListRequest } from "./github-releases.js";

/** Parse paginated tag names, rejecting malformed or duplicate records. */
export function parseGitHubTagPages(response: string): string[] {
  const pages: unknown = JSON.parse(response);
  if (!Array.isArray(pages) || !pages.length || !pages.every(Array.isArray))
    throw Error("Invalid GitHub tag inventory");
  const names = new Set<string>();
  for (const page of pages) {
    for (const record of page) {
      if (
        typeof record?.name !== "string" ||
        !record.name ||
        /[\r\n\0]/.test(record.name) ||
        names.has(record.name)
      )
        throw Error("Invalid or duplicate GitHub tag record");
      names.add(record.name);
    }
  }
  return [...names];
}

/** Retrieve a verified tag inventory for release selection. */
export function listGitHubTags(
  repository: string,
  request: GitHubReleaseListRequest = executeGitHubApi,
): string[] {
  const root = githubRepositoryPath(repository);
  return parseGitHubTagPages(
    request([
      "api",
      "--paginate",
      "--slurp",
      root + "/tags?per_page=100",
    ]),
  );
}
