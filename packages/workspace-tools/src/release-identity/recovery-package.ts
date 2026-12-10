import { execFileSync } from "node:child_process";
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
  if (commit !== undefined && !/^[a-f0-9]{40}$/i.test(commit))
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
  let file = resolve(base, selector, "package.json");
  if (!existsSync(file) || !statSync(file).isFile()) {
    const candidates = [
      ...new Set([
        resolve(base, "package.json"),
        ...workspaceManifestFiles(base, ["**"]),
      ]),
    ]
      .filter((path) => existsSync(path))
      .filter((path) => {
        const manifest: WorkspaceManifest = JSON.parse(
          readFileSync(path, "utf8"),
        );
        return manifest.name === selector;
      });
    if (candidates.length !== 1)
      throw new Error("Expected one package matching selector: " + selector);
    file = candidates[0];
  }
  const canonical = realpathSync(file);
  const path = relative(base, canonical);
  if (!path || path === ".." || path.startsWith(".." + sep) || isAbsolute(path))
    throw new Error("Package manifest escapes repository: " + selector);
  return {
    manifestPath: path.split(sep).join("/"),
    manifest: JSON.parse(readFileSync(canonical, "utf8")) as WorkspaceManifest,
  };
}

function resolveHistoricalManifest(
  base: string,
  selector: string,
  commit: string,
) {
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: base,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
  const paths = git("ls-tree", "-r", "-z", commit)
    .split("\0")
    .filter(Boolean)
    .flatMap((entry) => {
      const tab = entry.indexOf("\t");
      const metadata = entry.slice(0, tab);
      const path = entry.slice(tab + 1);
      return /^100(?:644|755) blob /.test(metadata) &&
        posix.basename(path) === "package.json" &&
        !path.split("/").includes("node_modules")
        ? [path]
        : [];
    });
  const read = (manifestPath: string) => ({
    manifestPath,
    manifest: JSON.parse(
      git("show", commit + ":" + manifestPath),
    ) as WorkspaceManifest,
  });
  const direct = posix.join(selector, "package.json");
  if (paths.includes(direct)) return read(direct);
  const matches = paths
    .map(read)
    .filter(({ manifest }) => manifest.name === selector);
  if (matches.length !== 1)
    throw new Error("Expected one package matching selector: " + selector);
  return matches[0];
}
