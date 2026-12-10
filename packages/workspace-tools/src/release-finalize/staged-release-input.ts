import {
  requireActionEnvironment,
  requireActionBoolean,
} from "../github-actions/environment.js";
import { githubRepositoryPath } from "../github-api/transport.js";
import { isFullGitSha } from "../git/reference.js";
import { loadRegistryPolicy } from "../release-publication/load-registry-policy.js";
import {
  artifactTypes,
  type ArtifactType,
} from "../release-publication/release-artifact.js";
import type {
  Publication,
  PublicationTarget,
} from "../release-publication/publication.js";
import type { StagedReleaseBatchInput } from "./staged-release-batch.js";
import type { StagedPendingInput } from "./staged-release-pending.js";

export type StagedReleaseOperation = "finalize" | "mark";
export type StagedReleaseActionInput =
  | ({ operation: "mark"; repository: string } & StagedPendingInput)
  | ({ operation: "finalize" } & StagedReleaseBatchInput);

/** Parse positive numeric release IDs without coercing arbitrary runner strings. */
export function parseStagedReleaseId(value: string): number {
  const id = Number(value);
  if (!/^[1-9][0-9]*$/.test(value) || !Number.isSafeInteger(id))
    throw Error("Invalid staged release ID");
  return id;
}

function parseTargets(value: string): PublicationTarget[] {
  const targets: unknown = JSON.parse(value);
  if (
    !Array.isArray(targets) ||
    targets.some(
      (target) =>
        !target || typeof target !== "object" || Array.isArray(target),
    )
  )
    throw Error("Invalid staged registry targets");
  return targets;
}

/** Parse action inputs before any remote reads or mutations. */
export function readStagedReleaseInput(
  operation: StagedReleaseOperation,
  env: Record<string, string | undefined>,
  loadPolicy: typeof loadRegistryPolicy = loadRegistryPolicy,
): StagedReleaseActionInput {
  const repository = requireActionEnvironment(env, "GITHUB_REPOSITORY");
  githubRepositoryPath(repository);
  if (operation === "mark") {
    const releaseId = parseStagedReleaseId(env.RELEASE_ID ?? "");
    const commit = env.RELEASE_COMMIT ?? "";
    if (!isFullGitSha(commit)) throw Error("Invalid staged release commit");
    const artifactType = env.ARTIFACT_TYPE || "npm";
    if (!Object.hasOwn(artifactTypes, artifactType))
      throw Error("Invalid staged artifact type");
    const publication: Publication = {
      schemaVersion: 1,
      tag: env.RELEASE_TAG ?? "",
      commit,
      package: env.PACKAGE_NAME ?? "",
      version: env.PACKAGE_VERSION ?? "",
      targets: parseTargets(env.TARGETS ?? "[]"),
      ...(artifactType !== "npm"
        ? {
            artifactType: artifactType as ArtifactType,
            variant: env.ARTIFACT_VARIANT ?? "",
          }
        : {}),
    };
    return { operation, repository, releaseId, publication };
  }
  if (operation !== "finalize") throw Error("Invalid staged release operation");
  const dryRun =
    env.DRY_RUN === undefined || env.DRY_RUN === ""
      ? true
      : requireActionBoolean(env.DRY_RUN, "dry-run");
  if (env.RELEASE_ID) parseStagedReleaseId(env.RELEASE_ID);
  return {
    operation,
    repository,
    dryRun,
    ...(env.RELEASE_ID ? { releaseId: env.RELEASE_ID } : {}),
    ...(env.BACKFILL_PACKAGE_PATTERN
      ? {
          backfill: {
            targets: env.BACKFILL_TARGETS
              ? parseTargets(env.BACKFILL_TARGETS)
              : loadPolicy(env.REGISTRY_DEFAULTS ?? "").requiredTargets,
            packagePattern: new RegExp(
              "^(?:" + env.BACKFILL_PACKAGE_PATTERN + ")$",
            ),
          },
        }
      : {}),
  };
}
