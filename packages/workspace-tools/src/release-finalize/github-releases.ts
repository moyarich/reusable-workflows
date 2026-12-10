import {
  executeGitHubApi,
  githubRepositoryPath,
} from "../github-api/transport.js";
import type { ReleaseCandidate } from "./find-canonical-release.js";

export type GitHubReleaseListRequest = (args: string[]) => string;

export type GitHubReleaseListResult =
  | { state: "known"; releases: ReleaseCandidate[] }
  | { state: "unknown"; reason: string };

/** Validate every page and release before accepting a complete release inventory. */
export function parseGitHubReleasePages(response: string): ReleaseCandidate[] {
  const pages: unknown = JSON.parse(response);
  if (
    !Array.isArray(pages) ||
    pages.length === 0 ||
    !pages.every(Array.isArray)
  )
    throw Error("Invalid GitHub release pages");
  const ids = new Set<number>();
  const releases: ReleaseCandidate[] = [];
  for (const page of pages) {
    for (const record of page) {
      if (
        !record ||
        typeof record !== "object" ||
        !Number.isSafeInteger(record.id) ||
        record.id <= 0 ||
        typeof record.tag_name !== "string" ||
        !record.tag_name ||
        /[\r\n\0]/.test(record.tag_name) ||
        typeof record.draft !== "boolean" ||
        (record.immutable !== undefined &&
          typeof record.immutable !== "boolean") ||
        (record.body != null && typeof record.body !== "string") ||
        ids.has(record.id)
      )
        throw Error("Invalid or duplicate GitHub release record");
      ids.add(record.id);
      releases.push(record);
    }
  }
  return releases;
}

/** Retrieve all release pages without treating API failures as an empty inventory. */
export function queryGitHubReleases(
  repository: string,
  request: GitHubReleaseListRequest = executeGitHubApi,
): GitHubReleaseListResult {
  const root = githubRepositoryPath(repository);
  try {
    const releases = parseGitHubReleasePages(
      request([
        "api",
        "--paginate",
        "--slurp",
        root + "/releases?per_page=100",
      ]),
    );
    return { state: "known", releases };
  } catch {
    return {
      state: "unknown",
      reason: "Unable to verify complete GitHub release inventory",
    };
  }
}

/** Require a verified release inventory for mutation and resolution operations. */
export function listGitHubReleases(
  repository: string,
  request?: GitHubReleaseListRequest,
): ReleaseCandidate[] {
  const result = queryGitHubReleases(repository, request);
  if (result.state === "unknown") throw Error(result.reason);
  return result.releases;
}
