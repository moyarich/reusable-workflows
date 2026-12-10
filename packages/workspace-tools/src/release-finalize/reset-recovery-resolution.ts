import {
  createRecoveryDependencies,
  resolveRecoveryPackageIdentity,
  type RecoveryDependencies,
} from "./recovery-dependencies.js";
import { validateRecoveryInput, type RecoveryInput } from "./recovery-input.js";
import { execFileSync } from "node:child_process";
import {
  evaluateRecoveryRegistryEligibility,
  type RecoveryRegistryState,
} from "../release-publication/recovery-registry-state.js";
import {
  lookupGitHubTagRef,
  requireKnownGitHubTagRef,
  type GitHubTagRef,
} from "./github-tag-ref.js";
import { selectRecoveryRelease } from "./recovery-release-selection.js";
import { prepareRecoveryReleaseBackup } from "./recovery-release-backup.js";
import type { ResetRecoveryResolution } from "./recovery-outputs.js";

export type ResetRecoveryInput = RecoveryInput;

export interface ResetRecoveryDependencies extends RecoveryDependencies {
  ref: (repository: string, tag: string) => GitHubTagRef;
  git: (args: string[]) => string;
}

export type ResetRecoveryOutcome =
  | { state: "blocked"; registry: RecoveryRegistryState }
  | {
      state: "resolved";
      registry: RecoveryRegistryState;
      result: ResetRecoveryResolution;
    };

/** Bind reset resolution to the checked-out repository and shared package APIs. */
export function createResetRecoveryDependencies(
  root: string,
): ResetRecoveryDependencies {
  return {
    ...createRecoveryDependencies(root),
    ref: lookupGitHubTagRef,
    git: (args) =>
      execFileSync("git", args, {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }).trim(),
  };
}

/** Resolve a reset without mutating release, tag or registry state. */
export function resolveResetRecovery(
  input: ResetRecoveryInput,
  dependencies: ResetRecoveryDependencies = createResetRecoveryDependencies(
    input.root,
  ),
): ResetRecoveryOutcome {
  validateRecoveryInput(input);
  const { package: pkg, identity } = resolveRecoveryPackageIdentity(
    input,
    dependencies.package,
  );
  const registry = dependencies.registry(pkg);
  const eligibility = evaluateRecoveryRegistryEligibility(registry);
  if (!eligibility.verified)
    throw Error(
      "Unable to establish registry state for " + pkg.name + "@" + pkg.version,
    );
  if (!eligibility.resetAllowed) return { state: "blocked", registry };
  const commit = dependencies.git(["rev-parse", "--verify", "HEAD^{commit}"]);
  if (!/^[a-f0-9]{40}$/i.test(commit)) throw Error("Invalid reset commit");
  const ref = requireKnownGitHubTagRef(
    dependencies.ref(input.repository, identity.tag),
  );
  const previousTagCommit =
    ref.state === "present"
      ? dependencies.git(["rev-parse", "--verify", ref.sha + "^{commit}"])
      : "";
  if (ref.state === "present" && !/^[a-f0-9]{40}$/i.test(previousTagCommit))
    throw Error("Invalid previous tag commit");
  const { release } = selectRecoveryRelease(
    dependencies.releases(input.repository),
    [],
    identity.tag,
    "package-json",
  );
  const backup = prepareRecoveryReleaseBackup(
    release,
    identity.tag,
    "reset",
    input.dryRun,
    false,
  );
  if (backup.disposition !== "eligible")
    throw Error(identity.tag + " is immutable; Reset cannot modify it");
  return {
    state: "resolved",
    registry,
    result: {
      package: pkg,
      identity,
      backup,
      matchMode: input.matchMode,
      commit,
      previousTagCommit,
    },
  };
}
