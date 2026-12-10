import { appendActionSummary } from "../github-actions/summary.js";
import { createStagedReleaseApi } from "./staged-release-api.js";
import { Argument, Command } from "commander";
import type { ArtifactType } from "../release-publication/release-artifact.ts";
import {
  readPublication,
  validatePublication,
  type Publication,
  type PublicationTarget,
} from "../release-publication/publication.ts";
import { queryPublication } from "../release-publication/query-publication.ts";
import {
  backfillRelease,
  stagedReleaseErrorMessage,
  finalizeRelease,
  recordPendingPublication,
} from "./finalize-staged-releases.ts";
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
  console.log(
    "Discover GitHub releases in " +
      repo +
      " (" +
      (e.DRY_RUN === "false" ? "live" : "dry run") +
      ")",
  );
  const releases = api.listReleases();
  if (e.BACKFILL_PACKAGE_PATTERN) {
    const targets: PublicationTarget[] = e.BACKFILL_TARGETS
      ? JSON.parse(e.BACKFILL_TARGETS)
      : loadRegistryPolicy(e.REGISTRY_DEFAULTS ?? "").requiredTargets;
    if (
      !Array.isArray(targets) ||
      !targets.some((target) => target.required !== false)
    )
      throw Error("Backfill requires explicit required registry targets");
    const packagePattern = new RegExp(
      "^(?:" + e.BACKFILL_PACKAGE_PATTERN + ")$",
    );
    const summary = ["## Staged release metadata recovery", ""];
    for (const release of releases.filter((r) => r.draft)) {
      const registryRows: string[] = [];
      let status;
      try {
        status = await backfillRelease({
          release,
          releases,
          packagePattern,
          targets,
          api,
          query,
          dryRun: e.DRY_RUN !== "false",
          report: (target, outcome) =>
            registryRows.push("  - " + target.alias + ": " + outcome),
          progress: (message) => console.log("  " + message),
        });
      } catch (error) {
        status = "blocked — " + stagedReleaseErrorMessage(error);
      }
      const tag = String(release.tag_name).replace(/[\r\n]/g, " ");
      summary.push(
        "- " + tag + " (#" + release.id + "): " + status,
        ...registryRows,
      );
    }
    if (summary.length === 2) summary.push("No drafts found.");
    const report = summary.join("\n") + "\n";
    console.log(report);
    appendActionSummary(report, e);
    return;
  }
  let failed = false;
  let eligible = 0;
  let skipped = 0;
  const drafts = releases.filter(
    (r) => r.draft && (!e.RELEASE_ID || String(r.id) === e.RELEASE_ID),
  );
  const summary = (line: string) => {
    console.log(line);
    appendActionSummary(line + "\n", e);
  };
  summary("## Staged release finalization");
  summary(
    "\nMode: " +
      (e.DRY_RUN === "false" ? "Publish verified releases" : "Preview only") +
      "\n",
  );
  summary(
    "Found " +
      releases.length +
      " releases: " +
      releases.filter((r) => !r.draft).length +
      " published; " +
      drafts.length +
      " drafts in scope.",
  );
  const counts = new Map();
  for (const release of drafts) {
    const display = String(
      release.name || release.tag_name || "Unnamed release",
    ).replace(/[\r\n]/g, " ");
    const rows = new Map();
    let label = display;
    console.log(
      "Inspect release #" +
        release.id +
        ": " +
        display +
        " (" +
        release.assets.length +
        " assets)",
    );
    try {
      const info = readPublication(release.body);
      if (!info) {
        skipped++;
        const duplicate = releases.some(
          (r) => !r.draft && r.tag_name === release.tag_name,
        );
        summary(
          "- Release #" +
            release.id +
            " (" +
            display +
            "): skipped — " +
            (duplicate
              ? "version already published (duplicate draft)"
              : "no publication metadata; " +
                release.assets.length +
                " assets; registry destinations unknown; no registry query performed"),
        );
        continue;
      }
      eligible++;
      label = info.package + "@" + info.version;
      console.log(
        "Staged release: " +
          label +
          " (#" +
          release.id +
          "); canonical tag " +
          info.tag +
          "; required registries " +
          info.targets
            .filter((t) => t.required !== false)
            .map((t) => t.alias)
            .join(", "),
      );
      const status = await finalizeRelease(
        release,
        api,
        query,
        e.DRY_RUN !== "false",
        (target, status) => {
          rows.set(target.alias, status);
          console.log("  [" + target.alias + "] " + status);
        },
        (message) => console.log("  " + message),
      );
      counts.set(status, (counts.get(status) ?? 0) + 1);
      summary(
        "- [" +
          label +
          "](" +
          release.html_url +
          "): " +
          status +
          "\n" +
          [...rows]
            .map(([alias, value]) => "  - " + alias + ": " + value + "\n")
            .join(""),
      );
    } catch (error) {
      failed = true;
      counts.set("blocked", (counts.get("blocked") ?? 0) + 1);
      console.error(
        "Release " + release.id + ": " + stagedReleaseErrorMessage(error),
      );
      summary(
        "- " +
          label +
          " (#" +
          release.id +
          "): blocked — " +
          stagedReleaseErrorMessage(error) +
          "\n" +
          [...rows]
            .map(([alias, value]) => "  - " + alias + ": " + value)
            .join("\n"),
      );
    }
  }
  summary(
    "\nDrafts inspected: " +
      drafts.length +
      "; staged releases: " +
      eligible +
      "; skipped: " +
      skipped +
      ".",
  );
  summary("\nDrafts created: 0");
  summary("Drafts updated: 0");
  summary("Drafts reused and published: " + (counts.get("published") ?? 0));
  summary(
    "Drafts skipped: " +
      (skipped +
        (counts.get("skipped — canonical release already published") ?? 0)),
  );
  summary("Drafts removed: 0");
  for (const [status, count] of counts) summary("- " + status + ": " + count);
  if (!eligible && !failed)
    summary("No staged releases require registry verification.");
  if (e.RELEASE_ID && !drafts.length) {
    const selected = releases.find((r) => String(r.id) === e.RELEASE_ID);
    if (!selected) {
      summary("Requested release ID not found.");
      failed = true;
    } else summary("Requested release is already published.");
  }
  if (failed) process.exitCode = 1;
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
