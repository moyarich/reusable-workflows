import { runStagedReleaseBatch } from "./staged-release-batch.js";
import { appendActionSummary } from "../github-actions/summary.js";
import { createStagedReleaseApi } from "./staged-release-api.js";
import { Argument, Command } from "commander";
import type { ArtifactType } from "../release-publication/release-artifact.ts";
import {
  validatePublication,
  type Publication,
  type PublicationTarget,
} from "../release-publication/publication.ts";
import { queryPublication } from "../release-publication/query-publication.ts";
import { recordPendingPublication } from "./finalize-staged-releases.ts";
import { loadRegistryPolicy } from "../release-publication/load-registry-policy.js";

/** Execute the selected staged-release operation. */
export async function runStagedRelease(operation: "finalize" | "mark") {
  const e = process.env,
    repo = e.GITHUB_REPOSITORY;
  const api = createStagedReleaseApi(repo ?? "");
  if (operation === "mark") {
    const release = api.release(Number(e.RELEASE_ID));
    if (!release.draft || String(release.id) !== e.RELEASE_ID)
      throw Error("Release identity changed");
    const info = validatePublication(
      {
        schemaVersion: 1,
        tag: e.RELEASE_TAG ?? "",
        commit: e.RELEASE_COMMIT ?? "",
        package: e.PACKAGE_NAME ?? "",
        version: e.PACKAGE_VERSION ?? "",
        targets: JSON.parse(e.TARGETS ?? "[]"),
        ...(e.ARTIFACT_TYPE && e.ARTIFACT_TYPE !== "npm"
          ? {
              artifactType: e.ARTIFACT_TYPE as ArtifactType,
              variant: e.ARTIFACT_VARIANT ?? "",
            }
          : {}),
      },
      release,
    );
    await recordPendingPublication(release, info, api);
    return;
  }
  const query = (info: Publication, target: PublicationTarget) =>
    queryPublication(info, target, e);
  const result = await runStagedReleaseBatch(
    {
      repository: repo ?? "",
      dryRun: e.DRY_RUN !== "false",
      ...(e.RELEASE_ID ? { releaseId: e.RELEASE_ID } : {}),
      ...(e.BACKFILL_PACKAGE_PATTERN
        ? {
            backfill: {
              targets: e.BACKFILL_TARGETS
                ? JSON.parse(e.BACKFILL_TARGETS)
                : loadRegistryPolicy(e.REGISTRY_DEFAULTS ?? "").requiredTargets,
              packagePattern: new RegExp(
                "^(?:" + e.BACKFILL_PACKAGE_PATTERN + ")$",
              ),
            },
          }
        : {}),
    },
    api,
    query,
    {
      log: console.log,
      error: console.error,
      summary: (message) => appendActionSummary(message, e),
    },
  );
  if (result.failed) process.exitCode = 1;
}

/** Create the staged-release finalization command. */
export function createFinalizeStagedReleasesCommand(): Command {
  return new Command("finalize-staged-releases")
    .description(
      "Finalize verified staged releases or record pending publication",
    )
    .addArgument(new Argument("<operation>").choices(["finalize", "mark"]))
    .action(runStagedRelease);
}
