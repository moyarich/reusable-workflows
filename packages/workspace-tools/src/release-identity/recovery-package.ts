import { createGitCommand } from "../git/command.js";
import { isFullGitSha } from "../git/reference.js";
import {
  selectRecoveryManifest,
  isRecoveryManifestPath,
} from "./recovery-manifest-selection.js";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { resolve, relative, isAbsolute, sep, posix } from "node:path";
import { workspaceManifestFiles } from "../workspace/discovery.js";
import type { WorkspaceManifest } from "../workspace/workspace.js";

/** Resolve a repository package path and read its current or historical identity. */
export function resolveRecoveryPackage(
  root: string,
  selector: string,
  commit?: string,
) {
  const base = realpathSync(root);
  validateRecoveryPackageSelector(selector);
  if (commit !== undefined && !isFullGitSha(commit))
    throw new Error("Expected a full historical commit SHA");

  const { manifestPath, manifest } =
    commit === undefined
      ? resolveCurrentManifest(base, selector)
      : resolveHistoricalManifest(base, selector, commit);
  return recoveryPackageIdentity(manifestPath, manifest);
}

/** Validate package selectors consistently across repository sources. */
export function validateRecoveryPackageSelector(selector: string): void {
  if (
    !selector ||
    /[\r\n\0]/.test(selector) ||
    isAbsolute(selector) ||
    selector.includes("\\") ||
    selector.split("/").includes("..")
  )
    throw new Error("Invalid package selector: " + selector);
}

/** Derive package metadata from a manifest independent of its source. */
export function recoveryPackageIdentity(
  manifestPath: string,
  manifest: WorkspaceManifest,
) {
  const directory = posix.dirname(manifestPath);
  if (
    typeof manifest.name !== "string" ||
    !manifest.name ||
    typeof manifest.version !== "string" ||
    !manifest.version
  )
    throw new Error("Package name/version is missing from " + manifestPath);
  return {
    name: manifest.name,
    version: manifest.version,
    directory,
    manifestPath,
    changelogPath: posix.join(directory, "CHANGELOG.md"),
    registry: manifest.publishConfig?.registry ?? "https://registry.npmjs.org",
  };
}

function resolveCurrentManifest(base: string, selector: string) {
  const read = (manifestPath: string) => {
    const canonical = realpathSync(resolve(base, manifestPath));
    const path = relative(base, canonical);
    if (
      !path ||
      path === ".." ||
      path.startsWith(".." + sep) ||
      isAbsolute(path)
    )
      throw new Error("Package manifest escapes repository: " + selector);
    return {
      manifestPath: path.split(sep).join("/"),
      manifest: JSON.parse(
        readFileSync(canonical, "utf8"),
      ) as WorkspaceManifest,
    };
  };
  const direct = resolve(base, selector, "package.json");
  if (existsSync(direct) && statSync(direct).isFile())
    return read(relative(base, direct).split(sep).join("/"));
  const paths = [
    resolve(base, "package.json"),
    ...workspaceManifestFiles(base, ["**"]),
  ]
    .filter((file) => existsSync(file))
    .map((file) => relative(base, file).split(sep).join("/"));
  return selectRecoveryManifest(selector, paths, read);
}

function resolveHistoricalManifest(
  base: string,
  selector: string,
  commit: string,
) {
  const git = createGitCommand(base);
  const paths = git(["ls-tree", "-r", "-z", commit])
    .split("\0")
    .filter(Boolean)
    .flatMap((entry) => {
      const tab = entry.indexOf("\t");
      if (tab < 0) throw Error("Invalid Git tree entry");
      const metadata = entry.slice(0, tab);
      const path = entry.slice(tab + 1);
      return /^100(?:644|755) blob /.test(metadata) &&
        isRecoveryManifestPath(path)
        ? [path]
        : [];
    });
  const read = (manifestPath: string) => ({
    manifestPath,
    manifest: JSON.parse(
      git(["show", commit + ":" + manifestPath]),
    ) as WorkspaceManifest,
  });
  return selectRecoveryManifest(selector, paths, read);
}
