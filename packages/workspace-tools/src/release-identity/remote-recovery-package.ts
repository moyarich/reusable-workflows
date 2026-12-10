import {
  executeGitHubApi,
  githubRepositoryPath,
} from "../github-api/transport.js";
import { isFullGitSha } from "../git/reference.js";
import {
  isRecoveryManifestPath,
  selectRecoveryManifest,
} from "./recovery-manifest-selection.js";
import type { WorkspaceManifest } from "../workspace/workspace.js";
import {
  recoveryPackageIdentity,
  validateRecoveryPackageSelector,
} from "./recovery-package.js";

export type RemoteRecoveryPackageRequest = (path: string) => string;

/** Resolve a package from a single remote commit without checking out caller code. */
export function resolveRemoteRecoveryPackage(
  repository: string,
  ref: string,
  selector: string,
  request: RemoteRecoveryPackageRequest = (path) =>
    executeGitHubApi(["api", path]),
): ReturnType<typeof recoveryPackageIdentity> {
  validateRecoveryPackageSelector(selector);
  const root = githubRepositoryPath(repository);
  if (!ref || /[\r\n\0]/.test(ref))
    throw Error("Invalid remote package source");
  const commit = JSON.parse(
    request(root + "/commits/" + encodeURIComponent(ref)),
  );
  const sha = commit?.sha;
  if (!isFullGitSha(sha)) throw Error("Invalid remote package commit");
  const tree = JSON.parse(request(root + "/git/trees/" + sha + "?recursive=1"));
  if (tree?.truncated !== false || !Array.isArray(tree.tree))
    throw Error("Repository tree is truncated or unverifiable");
  const paths: string[] = tree.tree
    .filter(
      (entry: { type?: string; mode?: string; path?: string }) =>
        entry?.type === "blob" &&
        /^100(?:644|755)$/.test(entry.mode ?? "") &&
        typeof entry.path === "string" &&
        isRecoveryManifestPath(entry.path),
    )
    .map((entry: { path: string }) => entry.path);
  const read = (path: string): WorkspaceManifest => {
    const record = JSON.parse(
      request(
        root +
          "/contents/" +
          path.split("/").map(encodeURIComponent).join("/") +
          "?ref=" +
          sha,
      ),
    );
    if (
      record?.type !== "file" ||
      record.path !== path ||
      record.encoding !== "base64" ||
      typeof record.content !== "string"
    )
      throw Error("Invalid remote manifest: " + path);
    return JSON.parse(Buffer.from(record.content, "base64").toString("utf8"));
  };
  const selected = selectRecoveryManifest(selector, paths, (manifestPath) => ({
    manifestPath,
    manifest: read(manifestPath),
  }));
  return recoveryPackageIdentity(selected.manifestPath, selected.manifest);
}
