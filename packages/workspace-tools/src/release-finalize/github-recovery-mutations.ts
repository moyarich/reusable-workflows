import { execFileSync } from "node:child_process";

export type GitHubRecoveryMutationRequest = (args: string[]) => void;

export interface GitHubRecoveryDraftFields {
  tag_name: string;
  name: string;
  body: string;
  prerelease: boolean;
}

/** Create or delete exact release records and tags through the GitHub API. */
export function createGitHubRecoveryMutations(
  repository: string,
  request: GitHubRecoveryMutationRequest = (args) => {
    execFileSync("gh", args, { stdio: ["ignore", "pipe", "pipe"] });
  },
) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository))
    throw Error("Invalid GitHub repository");
  const root = "repos/" + repository;
  return {
    deleteRelease(id: string): void {
      if (!/^[1-9][0-9]*$/.test(id)) throw Error("Invalid release ID");
      request(["api", "--method", "DELETE", root + "/releases/" + id]);
    },
    createDraft(fields: GitHubRecoveryDraftFields): void {
      request([
        "api",
        "--method",
        "POST",
        root + "/releases",
        "-f",
        "tag_name=" + fields.tag_name,
        "-f",
        "name=" + fields.name,
        "-f",
        "body=" + fields.body,
        "-F",
        "prerelease=" + String(fields.prerelease),
        "-F",
        "draft=true",
      ]);
    },
    deleteTag(tag: string): void {
      if (!tag || /[\r\n\0]/.test(tag)) throw Error("Invalid release tag");
      request([
        "api",
        "--method",
        "DELETE",
        root + "/git/refs/tags/" + encodeURIComponent(tag),
      ]);
    },
  };
}
