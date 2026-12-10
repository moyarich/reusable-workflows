import { listGitHubReleases } from "./github-releases.js";
import {
  requireKnownGitHubTagRef,
  lookupGitHubTagRef,
} from "./github-tag-ref.js";
import {
  executeGitHubApi,
  executeGitHubApiBinary,
  githubRepositoryPath,
} from "../github-api/transport.js";
import type { StagedGitHubRelease } from "./finalize-staged-releases.js";
import type { ReleaseAsset } from "../release-publication/release-artifact.js";
import type { Publication } from "../release-publication/publication.js";
import { verifyStagedReleaseArchive } from "./staged-release-archive.js";
import { isFullGitSha } from "../git/reference.js";

/** Compose the repository-scoped staged release API separately from its CLI. */
export function createStagedReleaseApi(
  repository: string,
  progress: (message: string) => void = console.log,
) {
  const root = githubRepositoryPath(repository);
  const gh = (...args: string[]) => executeGitHubApi(args);
  const get = (path: string) => JSON.parse(gh("api", path));
  const paginatedReleases = (): StagedGitHubRelease[] =>
    listGitHubReleases(repository) as StagedGitHubRelease[];
  return {
    listReleases: paginatedReleases,
    updateBody: (id: number, body: string): StagedGitHubRelease =>
      JSON.parse(
        gh(
          "api",
          "--method",
          "PATCH",
          root + "/releases/" + id,
          "-f",
          "body=" + body,
        ),
      ),
    release: (id: number): StagedGitHubRelease => get(root + "/releases/" + id),
    commit: (tag: string): string => {
      const sha = get(root + "/commits/" + encodeURIComponent(tag))?.sha;
      if (!isFullGitSha(sha)) throw Error("Invalid staged release commit");
      return sha;
    },
    tagExists: (tag: string) =>
      !!tag &&
      requireKnownGitHubTagRef(lookupGitHubTagRef(repository, tag)).state ===
        "present",
    publish: (id: number, tag: string) => {
      const result = JSON.parse(
        gh(
          "api",
          "--method",
          "PATCH",
          root + "/releases/" + id,
          "-F",
          "draft=false",
          "-f",
          "tag_name=" + tag,
        ),
      );
      if (result.draft !== false || result.tag_name !== tag)
        throw Error("Release publication not confirmed");
    },

    archive: (
      asset: ReleaseAsset,
      info: Publication,
      companionAssets?: ReleaseAsset[],
    ) =>
      verifyStagedReleaseArchive(
        asset,
        info,
        (entry) => {
          if (!Number.isSafeInteger(entry.id) || entry.id <= 0)
            throw Error("Invalid release asset ID");
          return executeGitHubApiBinary(
            [
              "api",
              "-H",
              "Accept: application/octet-stream",
              root + "/releases/assets/" + entry.id,
            ],
            { maxBuffer: 128 * 1024 * 1024 },
          );
        },
        companionAssets,
        progress,
      ),
  };
}
