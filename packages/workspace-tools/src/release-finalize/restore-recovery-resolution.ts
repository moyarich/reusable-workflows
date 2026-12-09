import { resolveRecoveryPackage } from "../release-identity/recovery-package.js";
import { resolveRecoveryIdentity } from "../release-identity/recovery-identity.js";
import { resolveRestoreSource } from "../release-identity/restore-source.js";
import {
  verifyRestoreArtifactEquivalenceAny,
  type RestoreEquivalenceAttempt,
} from "../release-identity/restore-equivalence.js";
import {
  inspectRecoveryRegistryState,
  evaluateRecoveryRegistryEligibility,
  type RecoveryRegistryState,
} from "../release-publication/recovery-registry-state.js";
import { verifyGitHubPackageAbsence } from "../release-publication/github-package-absence.js";
import { listGitHubTags } from "./github-tags.js";
import { listGitHubReleases } from "./github-releases.js";
import { selectRecoveryRelease } from "./recovery-release-selection.js";
import { prepareRecoveryReleaseBackup } from "./recovery-release-backup.js";
import type { RestoreRecoveryResolution } from "./recovery-outputs.js";

export interface RestoreRecoveryInput {
  root: string;
  repository: string;
  selector: string;
  source: string;
  matchMode: "exact" | "package-json";
  exactTag: string;
  customTagPrefix: string;
  dryRun: boolean;
  skipFinalized: boolean;
}

export interface RestoreRecoveryDependencies {
  source: typeof resolveRestoreSource;
  package: typeof resolveRecoveryPackage;
  registry: (identity: {
    name: string;
    version: string;
  }) => RecoveryRegistryState;
  equivalence: typeof verifyRestoreArtifactEquivalenceAny;
  tags: typeof listGitHubTags;
  releases: typeof listGitHubReleases;
}

export type RestoreRecoveryOutcome =
  | { state: "resolved"; result: RestoreRecoveryResolution }
  | { state: "mismatch"; attempts: RestoreEquivalenceAttempt[] };

/** Bind resolution to the existing package APIs and registry credentials. */
export function createRestoreRecoveryDependencies(
  root: string,
): RestoreRecoveryDependencies {
  return {
    source: resolveRestoreSource,
    package: resolveRecoveryPackage,
    registry: (identity) =>
      inspectRecoveryRegistryState(
        identity,
        process.env.GH_TOKEN,
        undefined,
        (name) =>
          verifyGitHubPackageAbsence(
            root,
            name,
            process.env.GH_PACKAGE_OWNER_TOKEN,
          ),
      ),
    equivalence: verifyRestoreArtifactEquivalenceAny,
    tags: listGitHubTags,
    releases: listGitHubReleases,
  };
}

/** Resolve a historical restore without mutating GitHub release or tag state. */
export function resolveRestoreRecovery(
  input: RestoreRecoveryInput,
  dependencies: RestoreRecoveryDependencies = createRestoreRecoveryDependencies(
    input.root,
  ),
): RestoreRecoveryOutcome {
  const source = dependencies.source(input.source, input.repository);
  if (!/^[a-f0-9]{40}$/i.test(source.commit))
    throw Error("Invalid restore commit");
  const pkg = dependencies.package(input.root, input.selector, source.commit);
  const identity = resolveRecoveryIdentity({
    packageName: pkg.name,
    packageDirectory: pkg.directory,
    version: pkg.version,
    customTagPrefix: input.customTagPrefix,
    matchMode: input.matchMode,
    exactTag: input.exactTag,
  });
  const registry = dependencies.registry(pkg);
  const eligibility = evaluateRecoveryRegistryEligibility(registry);
  if (!eligibility.restoreAllowed)
    throw Error(
      "Unable to verify both registry states; Restore cannot proceed",
    );
  const registries = [
    ...(registry.npm === "published" ? ["https://registry.npmjs.org"] : []),
    ...(registry.github === "published" ? ["https://npm.pkg.github.com"] : []),
  ];
  const equivalence = registries.length
    ? dependencies.equivalence(
        input.root,
        input.selector,
        source.commit,
        registries,
      )
    : { equivalent: true, matchedRegistry: null, attempts: [] };
  if (
    !equivalence.equivalent ||
    (registries.length > 0 &&
      !registries.includes(equivalence.matchedRegistry ?? ""))
  )
    return { state: "mismatch", attempts: equivalence.attempts };
  const selection = selectRecoveryRelease(
    dependencies.releases(input.repository),
    dependencies.tags(input.repository),
    identity.tag,
    input.matchMode,
  );
  const backup = prepareRecoveryReleaseBackup(
    selection.release,
    identity.tag,
    "restore",
    input.dryRun,
    input.skipFinalized,
  );
  if (backup.disposition === "blocked")
    throw Error(identity.tag + " is immutable; Restore cannot modify it");
  return {
    state: "resolved",
    result: {
      package: pkg,
      identity,
      source,
      backup,
      registry,
      matchedTag: selection.matchedTag,
      status: registries.length ? "matched" : "not-required",
      matchedRegistry: equivalence.matchedRegistry ?? "",
      attempts: equivalence.attempts,
    },
  };
}
