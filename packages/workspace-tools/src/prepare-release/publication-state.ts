import { execFileSync } from "node:child_process";
import semver from "semver";
import type { WorkspacePackage } from "../workspace/workspace.ts";

/** Verified stable registry versions; null represents a verified first release. */
export type PublishedVersions = Record<string, string | null>;
/** Package name and declared version used for reconciliation. */
export interface DeclaredRelease {
  name: string;
  version: string;
}
/** Injectable npm command runner for registry discovery. */
export type RegistryCommand = (
  command: string,
  args: string[],
  options: {
    cwd: string;
    encoding: "utf8";
    stdio: ["ignore", "pipe", "pipe"];
    env?: NodeJS.ProcessEnv;
  },
) => string;

// Query actual registry versions rather than assuming a local tag was published.
// Registry/network/authentication failures are never treated as first releases.
/** An unsuccessful registry query; it never establishes publication state. */
export class PublicationLookupError extends Error {
  readonly packageName: string;
  readonly notFound: boolean;

  constructor(packageName: string, notFound: boolean, cause: unknown) {
    super(
      "Unable to verify publication state for " +
        packageName +
        (notFound
          ? "; registry returned E404. Verify registry access and package absence; for a confirmed unpublished package, supply --changesets-state with publishedVersions[" +
            packageName +
            "] set to null"
          : "; check registry access or supply verified --changesets-state"),
      { cause },
    );
    this.packageName = packageName;
    this.notFound = notFound;
  }
}

/** Verify a GitHub Packages miss with an owner-wide, authenticated inventory.
 * Repository-scoped tokens cannot prove owner-wide absence; require a
 * separately configured owner credential and a successful inventory response.
 */
export function verifyGitHubPackageAbsence(
  root: string,
  pkg: WorkspacePackage,
  run: RegistryCommand = execFileSync,
): boolean {
  if (
    pkg.manifest.publishConfig?.registry?.replace(/\/$/, "") !==
      "https://npm.pkg.github.com" ||
    !process.env.GH_PACKAGE_OWNER_TOKEN
  )
    return false;
  const match = /^@([a-z\d-]+)\/([a-z\d._-]+)$/i.exec(pkg.manifest.name);
  if (!match) return false;
  const [, owner, name] = match;
  const options = {
    cwd: root,
    env: { ...process.env, GH_TOKEN: process.env.GH_PACKAGE_OWNER_TOKEN },
    encoding: "utf8" as const,
    stdio: ["ignore", "pipe", "pipe"] as ["ignore", "pipe", "pipe"],
  };
  try {
    const account = JSON.parse(run("gh", ["api", "user"], options));
    if (account?.login?.toLowerCase() !== owner.toLowerCase()) {
      console.error(
        "GitHub package inventory credential does not belong to the package owner.",
      );
      return false;
    }
    const pages = JSON.parse(
      run(
        "gh",
        [
          "api",
          "--paginate",
          "--slurp",
          "user/packages?package_type=npm&per_page=100",
        ],
        options,
      ),
    );
    return (
      Array.isArray(pages) &&
      pages.length > 0 &&
      pages.every(
        (page) =>
          Array.isArray(page) &&
          page.every(
            (entry) =>
              typeof entry?.name === "string" &&
              ![name, pkg.manifest.name].includes(entry.name),
          ),
      )
    );
  } catch (error) {
    const failure = error as { status?: number; stderr?: string | Buffer };
    const status = String(failure.stderr ?? "").match(/HTTP (\\d{3})/)?.[1];
    console.error(
      "GitHub package inventory verification failed" +
        (status ? " (HTTP " + status + ")" : "") +
        "; check the owner credential and read:packages permission.",
    );
    return false;
  }
}

/** Query stable versions; require independent evidence before treating a miss as unpublished. */
export function discoverPublishedVersions(
  root: string,
  packages: WorkspacePackage[],
  run: RegistryCommand = execFileSync,
): PublishedVersions {
  const published: PublishedVersions = Object.create(null);
  for (const pkg of packages) {
    const name = pkg.manifest.name;
    const args = [
      "view",
      name,
      "versions",
      "--json",
      "--prefer-online",
      "--fetch-retries=0",
      "--fetch-timeout=30000",
    ];
    if (pkg.manifest.publishConfig?.registry)
      args.push("--registry", pkg.manifest.publishConfig.registry);
    let raw;
    try {
      raw = run("npm", args, {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      // A registry may conceal unauthorized packages with 404. Do not
      // infer a first release or fall back to a version bump on this error.
      let notFound = false;
      if (error && typeof error === "object" && "stdout" in error) {
        try {
          const response = JSON.parse(String(error.stdout));
          notFound = response?.error?.code === "E404";
        } catch {
          // Unstructured failures are not eligible for a provisional draft.
        }
      }
      if (notFound && verifyGitHubPackageAbsence(root, pkg, run)) {
        published[name] = null;
        continue;
      }
      throw new PublicationLookupError(name, notFound, error);
    }
    let versions: unknown;
    try {
      versions = JSON.parse(raw);
    } catch {
      throw new Error("Invalid registry response for " + name);
    }
    if (typeof versions === "string") versions = [versions];
    if (
      !Array.isArray(versions) ||
      !versions.length ||
      versions.some((v) => typeof v !== "string" || !semver.valid(v))
    )
      throw new Error("Invalid published versions for " + name);
    const latest = versions
      .filter((v) => !semver.prerelease(v))
      .sort(semver.compare)
      .at(-1);
    if (!latest)
      throw new Error(
        "No stable published version for " +
          name +
          "; use native release preparation",
      );
    published[name] = latest;
  }
  return published;
}

/** Select declared stable versions that are ahead of verified publication. */
export function pendingDeclaredReleases<T extends DeclaredRelease>(
  packages: T[],
  published: PublishedVersions,
): T[] {
  return packages.filter(({ name, version }) => {
    if (!Object.hasOwn(published, name))
      throw new Error("Missing verified publication state for " + name);
    const baseline = published[name];
    if (
      !semver.valid(version) ||
      semver.prerelease(version) ||
      (baseline !== null &&
        (!semver.valid(baseline) || semver.prerelease(baseline)))
    )
      throw new Error("Unsupported stable publication state for " + name);
    return baseline === null || semver.gt(version, baseline);
  });
}
