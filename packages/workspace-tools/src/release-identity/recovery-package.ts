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
  if (
    !selector ||
    isAbsolute(selector) ||
    selector.includes("\\") ||
    selector.split("/").includes("..")
  )
    throw new Error("Invalid package selector: " + selector);
  let file = resolve(base, selector, "package.json");
  if (!existsSync(file) || !statSync(file).isFile()) {
    const candidates = [
      resolve(base, "package.json"),
      ...workspaceManifestFiles(base, ["**"]),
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
  const manifestPath = path.split(sep).join("/");
  const directory = posix.dirname(manifestPath);
  if (commit !== undefined && !/^[a-f0-9]{40}$/i.test(commit))
    throw new Error("Expected a full historical commit SHA");
  const manifest: WorkspaceManifest = JSON.parse(
    commit === undefined
      ? readFileSync(canonical, "utf8")
      : execFileSync("git", ["show", commit + ":" + manifestPath], {
          cwd: base,
          encoding: "utf8",
        }),
  );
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
