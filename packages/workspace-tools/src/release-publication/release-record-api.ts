import {
  executeGitHubApi,
  githubRepositoryPath,
  type GitHubApiExecutionOptions,
} from "../github-api/transport.js";
import { listGitHubReleases } from "../release-finalize/github-releases.js";
import { validateReleaseRecordResponse } from "../release-finalize/github-release-response.js";
import { isFullGitSha } from "../git/reference.js";
import type { ReleaseRecordApi } from "./release-record.js";

export type ReleaseRecordRequest = (
  args: string[],
  options?: GitHubApiExecutionOptions,
) => string;

/** Compose the release-record API using shared transport and response validation. */
export function createReleaseRecordApi(
  repository: string,
  request: ReleaseRecordRequest = executeGitHubApi,
): ReleaseRecordApi {
  const root = githubRepositoryPath(repository);
  const path = root + "/releases";
  const releasePath = (id: number) => {
    if (!Number.isSafeInteger(id) || id <= 0) throw Error("Invalid release ID");
    return path + "/" + id;
  };
  const gh = (
    args: string[],
    fields?: Record<string, string | boolean>,
  ): unknown =>
    JSON.parse(
      request(
        ["api", ...args, ...(fields ? ["--input", "-"] : [])],
        fields ? { input: JSON.stringify(fields) } : {},
      ),
    );
  return {
    list: () =>
      listGitHubReleases(repository, request).map((record) =>
        validateReleaseRecordResponse(record),
      ),
    get: (id) => validateReleaseRecordResponse(gh([releasePath(id)]), id),
    create: (fields) =>
      validateReleaseRecordResponse(gh(["--method", "POST", path], fields)),
    update: (id, fields) =>
      validateReleaseRecordResponse(
        gh(["--method", "PATCH", releasePath(id)], fields),
        id,
      ),
    branchCommit: (branch) => {
      if (!branch || /[\r\n\0]/.test(branch))
        throw Error("Invalid release branch");
      const value = gh([
        root + "/git/ref/heads/" + encodeURIComponent(branch),
      ]) as {
        ref?: unknown;
        object?: { sha?: unknown; type?: unknown };
      } | null;
      if (
        value?.ref !== "refs/heads/" + branch ||
        value.object?.type !== "commit" ||
        !isFullGitSha(value.object.sha)
      )
        throw Error("Invalid release branch response");
      return value.object.sha;
    },
  };
}
