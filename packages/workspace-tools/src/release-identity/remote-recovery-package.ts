import { execFileSync } from "node:child_process";
import { posix } from "node:path";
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
    execFileSync("gh", ["api", path], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    }),
): ReturnType<typeof recoveryPackageIdentity> {
  validateRecoveryPackageSelector(selector);
  if (
    !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) ||
    !ref ||
    /[\r\n\0]/.test(ref)
  )
    throw Error("Invalid remote package source");
  const root = "repos/" + repository;
  const commit = JSON.parse(
    request(root + "/commits/" + encodeURIComponent(ref)),
  );
  const sha = commit?.sha;
  if (typeof sha !== "string" || !/^[a-f0-9]{40}$/i.test(sha))
    throw Error("Invalid remote package commit");
  const tree = JSON.parse(request(root + "/git/trees/" + sha + "?recursive=1"));
  if (tree?.truncated !== false || !Array.isArray(tree.tree))
    throw Error("Repository tree is truncated or unverifiable");
  const paths: string[] = tree.tree
    .filter(
      (entry: { type?: string; mode?: string; path?: string }) =>
        entry?.type === "blob" &&
        /^100(?:644|755)$/.test(entry.mode ?? "") &&
        typeof entry.path === "string" &&
        posix.basename(entry.path) === "package.json" &&
        !entry.path.split("/").includes("node_modules"),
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
  const direct = posix.join(selector, "package.json");
  if (paths.includes(direct))
    return recoveryPackageIdentity(direct, read(direct));
  const matches = paths
    .map((path) => ({ path, manifest: read(path) }))
    .filter(({ manifest }) => manifest.name === selector);
  if (matches.length !== 1)
    throw Error("Expected one package matching selector: " + selector);
  const match = matches[0]!;
  return recoveryPackageIdentity(match.path, match.manifest);
}
