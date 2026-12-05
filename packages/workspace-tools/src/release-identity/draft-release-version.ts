import semver, { type ReleaseType } from "semver";

const bumps = [
  "major",
  "minor",
  "patch",
  "premajor",
  "preminor",
  "prepatch",
  "prerelease",
] as const;

function parseVersion(value: string) {
  const version = /^\d+\.\d+\.\d+/.test(value) ? semver.parse(value) : null;
  if (!version) throw Error("Invalid semantic version: " + value);
  return version;
}

function bumpVersion(baseline: string, bump: ReleaseType): string {
  const version = parseVersion(baseline);
  const core = `${version.major}.${version.minor}.${version.patch}`;
  // Explicit draft bumps historically increment the core even for prereleases.
  // A prerelease bump on an existing prerelease advances its last identifier.
  if (bump === "prerelease" && version.prerelease.length) {
    const parts = [...version.prerelease];
    const last = parts.at(-1);
    if (typeof last === "number") parts[parts.length - 1] = last + 1;
    else parts.push(0);
    return core + "-" + parts.join(".");
  }
  return semver.inc(core, bump) ?? "";
}

export interface DraftVersionOptions {
  persistent?: string;
  planned?: string;
  explicit?: string;
  mode?: string;
  bump?: string;
  exact?: string;
  previousTag?: string;
  prefix?: string;
  initial: string;
  readManifest: (prepared?: boolean) => string;
}

export function resolveDraftReleaseVersion(
  options: DraftVersionOptions,
): string {
  const {
    persistent,
    planned,
    explicit = "",
    mode,
    bump = "patch",
    exact,
    previousTag = "",
    prefix = "",
    initial,
    readManifest,
  } = options;
  let version = explicit;
  if (persistent || planned) {
    version = persistent || planned!;
  } else if (mode === "exact") {
    if (!exact) throw Error("exact-version is required for exact mode");
    version = exact;
  } else if (mode === "package-json") {
    version = readManifest();
  } else if ((!mode || mode === "auto") && !explicit && previousTag) {
    const current = readManifest(true);
    version =
      current &&
      previousTag.startsWith(prefix) &&
      semver.gt(
        parseVersion(current),
        parseVersion(previousTag.slice(prefix.length)),
      )
        ? current
        : "";
  } else if (mode === "auto" || mode === "bump" || (!mode && !explicit)) {
    const kind = bump || "patch";
    if (!bumps.includes(kind as (typeof bumps)[number]))
      throw Error("Invalid version bump: " + kind);
    const previous = previousTag.startsWith(prefix)
      ? previousTag.slice(prefix.length)
      : "";
    const current = readManifest();
    if (current) parseVersion(current);
    version =
      !previous && mode !== "bump"
        ? explicit || initial
        : bumpVersion(
            mode === "bump" ? current || previous || initial : previous,
            kind as ReleaseType,
          );
  } else if (mode) {
    throw Error("Invalid version mode: " + mode);
  }
  if (version) parseVersion(version);
  return version;
}
