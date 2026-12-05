import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import semver from "semver";
import { packageInfo, workspacePackages } from "../workspace/workspace.ts";

/** Release scope is independent of the distributable artifact. */
export type ReleaseTarget =
  | {
      scope: "repository";
      artifactType: "none";
      directory: ".";
      name: string;
      version: string;
      tag: string;
    }
  | {
      scope: "package";
      artifactType: "npm";
      directory: string;
      name: string;
      version: string;
      tag: string;
    };

/** Discover explicitly enabled repository releases and eligible npm packages. */
export function discoverReleaseTargets(
  root: string,
  includeRepository = false,
): ReleaseTarget[] {
  const manifest = packageInfo(root, ".");
  const packages = workspacePackages(root).filter(
    (p) => p.manifest.private !== true,
  );
  if (manifest.manifest.private !== true) packages.unshift(manifest);
  const targets: ReleaseTarget[] = packages.map(
    ({ directory, manifest: { name, version } }) => ({
      scope: "package",
      artifactType: "npm",
      directory,
      name,
      version,
      tag: name + "@" + version,
    }),
  );
  if (includeRepository) {
    const { name, version } = manifest.manifest;
    targets.unshift({
      scope: "repository",
      artifactType: "none",
      directory: ".",
      name,
      version,
      tag: "v" + version,
    });
  }
  return targets;
}

/** Prepare only the repository manifest and root lockfile, never workspace versions. */
export function prepareRepositoryRelease(
  root: string,
  version: string,
  write = false,
) {
  const target = discoverReleaseTargets(root, true).find(
    (t) => t.scope === "repository",
  )!;
  if (semver.valid(version) !== version || semver.prerelease(version))
    throw Error("Expected stable repository version");
  if (!semver.valid(target.version) || semver.lt(version, target.version))
    throw Error("Repository version cannot move backward");
  const manifestFile = resolve(root, "package.json");
  const lockFile = resolve(root, "package-lock.json");
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
  const lock = JSON.parse(readFileSync(lockFile, "utf8"));
  if (
    lock.version !== target.version ||
    lock.packages?.[""]?.version !== target.version
  )
    throw Error("Root lockfile version mismatch");
  const changelog = readFileSync(resolve(root, "CHANGELOG.md"), "utf8");
  const sections = [...changelog.matchAll(/^## (.+)$/gm)];
  const matches = sections.filter(
    (h) =>
      h[1] === "[" + version + "]" || h[1].startsWith("[" + version + "] - "),
  );
  if (matches.length !== 1)
    throw Error("Expected one reviewed repository changelog section");
  const heading = matches[0];
  const index = sections.indexOf(heading);
  if (
    !changelog
      .slice(
        heading.index + heading[0].length,
        sections[index + 1]?.index ?? changelog.length,
      )
      .trim()
  )
    throw Error("Empty repository release notes");
  const changedFiles =
    version === target.version ? [] : [manifestFile, lockFile];
  if (write && changedFiles.length) {
    manifest.version = version;
    lock.version = version;
    lock.packages[""].version = version;
    writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
    writeFileSync(lockFile, JSON.stringify(lock, null, 2) + "\n");
  }
  return {
    ...target,
    currentVersion: target.version,
    version,
    tag: "v" + version,
    changedFiles,
  };
}
