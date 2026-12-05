import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import semver from "semver";
import type { WorkspaceManifest } from "../workspace/workspace.ts";

const fields = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
] as const;

export function hasReleaseFileChanges(
  directory: string,
  files: string[],
  previousManifest: (file: string) => WorkspaceManifest,
  currentManifest: () => WorkspaceManifest,
): boolean {
  const prefix = directory === "." ? "" : directory + "/";
  return files.some((file) => {
    const relative = file.startsWith(prefix) ? file.slice(prefix.length) : file;
    if (relative !== "package.json")
      return relative !== "package-lock.json" && relative !== "CHANGELOG.md";
    const previous = previousManifest(file);
    const current = currentManifest();
    return fields.some(
      (field) =>
        JSON.stringify(Object.entries(previous[field] ?? {}).sort()) !==
        JSON.stringify(Object.entries(current[field] ?? {}).sort()),
    );
  });
}

export function hasIncompatibleWorkspaceDependency(
  manifest: WorkspaceManifest,
  plannedVersions: ReadonlyMap<string, string>,
): boolean {
  return fields.some((field) =>
    Object.entries(manifest[field] ?? {}).some(([name, range]) => {
      const version = plannedVersions.get(name);
      return (
        version !== undefined &&
        typeof range === "string" &&
        semver.validRange(range) !== null &&
        !semver.satisfies(version, range)
      );
    }),
  );
}

interface DraftCandidate {
  name: string;
  directory: string;
}

export function selectChangedDraftPackages<T extends DraftCandidate>(
  root: string,
  packages: T[],
  bump = "patch",
): T[] {
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  const manifests = new Map<string, WorkspaceManifest>();
  function manifest(pkg: T): WorkspaceManifest {
    const cached = manifests.get(pkg.name);
    if (cached) return cached;
    const parsed = JSON.parse(
      readFileSync(resolve(root, pkg.directory, "package.json"), "utf8"),
    ) as WorkspaceManifest;
    manifests.set(pkg.name, parsed);
    return parsed;
  }
  const selected = new Set(
    packages
      .filter((pkg) => {
        const prefix = pkg.directory === "." ? pkg.name : pkg.directory;
        const [latest] = git(
          "tag",
          "--sort=-version:refname",
          "--list",
          prefix + "@*",
          pkg.name + "@*",
        ).split("\n");
        if (!latest) return true;
        const files = git(
          "diff",
          "--name-only",
          latest,
          "HEAD",
          "--",
          pkg.directory,
        )
          .split("\n")
          .filter(Boolean);
        return hasReleaseFileChanges(
          pkg.directory,
          files,
          (file) => JSON.parse(git("show", latest + ":" + file)),
          () => manifest(pkg),
        );
      })
      .map(({ name }) => name),
  );

  if (bump === "major" || bump === "minor" || bump === "patch") {
    const plannedVersions = new Map<string, string>();
    const rememberVersion = (pkg: T) => {
      const version = semver.coerce(manifest(pkg).version);
      const next = version && semver.inc(version, bump);
      if (next) plannedVersions.set(pkg.name, next);
    };
    // Preserve the workflow's fixed-point expansion for transitive dependents.
    for (const pkg of packages)
      if (selected.has(pkg.name)) rememberVersion(pkg);
    let added = true;
    while (added) {
      added = false;
      for (const pkg of packages) {
        if (
          !selected.has(pkg.name) &&
          hasIncompatibleWorkspaceDependency(manifest(pkg), plannedVersions)
        ) {
          selected.add(pkg.name);
          rememberVersion(pkg);
          added = true;
        }
      }
    }
  }
  return packages.filter(({ name }) => selected.has(name));
}
