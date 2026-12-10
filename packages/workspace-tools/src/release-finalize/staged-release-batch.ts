import {
  readPublication,
  type PublicationTarget,
} from "../release-publication/publication.js";
import {
  backfillRelease,
  finalizeRelease,
  stagedReleaseErrorMessage,
} from "./finalize-staged-releases.js";
import type { createStagedReleaseApi } from "./staged-release-api.js";

export interface StagedReleaseBatchInput {
  repository: string;
  dryRun: boolean;
  releaseId?: string;
  backfill?: { targets: PublicationTarget[]; packagePattern: RegExp };
}

export interface StagedReleaseBatchReporter {
  log: (message: string) => void;
  error: (message: string) => void;
  summary: (message: string) => void;
}

export interface StagedReleaseBatchResult {
  failed: boolean;
}

/** Process an inventory with injectable API, registry queries and reporting. */
export async function runStagedReleaseBatch(
  input: StagedReleaseBatchInput,
  api: ReturnType<typeof createStagedReleaseApi>,
  query: Parameters<typeof finalizeRelease>[2],
  reporter: StagedReleaseBatchReporter = {
    log: () => {},
    error: () => {},
    summary: () => {},
  },
): Promise<StagedReleaseBatchResult> {
  reporter.log(
    "Discover GitHub releases in " +
      input.repository +
      " (" +
      (!input.dryRun ? "live" : "dry run") +
      ")",
  );
  const releases = api.listReleases();
  if (input.backfill) {
    const { targets, packagePattern } = input.backfill;
    if (
      !Array.isArray(targets) ||
      !targets.some((target) => target.required !== false)
    )
      throw Error("Backfill requires explicit required registry targets");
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
          dryRun: input.dryRun,
          report: (target, outcome) =>
            registryRows.push("  - " + target.alias + ": " + outcome),
          progress: (message) => reporter.log("  " + message),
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
    reporter.log(report);
    reporter.summary(report);
    return { failed: false };
  }
  let failed = false;
  let eligible = 0;
  let skipped = 0;
  const drafts = releases.filter(
    (r) => r.draft && (!input.releaseId || String(r.id) === input.releaseId),
  );
  const summary = (line: string) => {
    reporter.log(line);
    reporter.summary(line + "\n");
  };
  summary("## Staged release finalization");
  summary(
    "\nMode: " +
      (!input.dryRun ? "Publish verified releases" : "Preview only") +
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
  const counts = new Map<string, number>();
  for (const release of drafts) {
    const display = String(
      release.name || release.tag_name || "Unnamed release",
    ).replace(/[\r\n]/g, " ");
    const rows = new Map<string, string>();
    let label = display;
    reporter.log(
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
      reporter.log(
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
        input.dryRun,
        (target, status) => {
          rows.set(target.alias, status);
          reporter.log("  [" + target.alias + "] " + status);
        },
        (message) => reporter.log("  " + message),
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
      reporter.error(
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
  if (input.releaseId && !drafts.length) {
    const selected = releases.find((r) => String(r.id) === input.releaseId);
    if (!selected) {
      summary("Requested release ID not found.");
      failed = true;
    } else summary("Requested release is already published.");
  }
  return { failed };
}
