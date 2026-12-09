import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Argument, Command } from "commander";
import {
  verifyArtifact,
  verifyNpmZip,
  archiveChecksums,
  type ArtifactType,
  type ReleaseAsset,
} from "../release-publication/release-artifact.ts";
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
  type StagedGitHubRelease,
} from "./finalize-staged-releases.ts";
import { loadRegistryPolicy } from "../release-publication/load-registry-policy.js";

/** Execute the selected staged-release operation. */
export async function runStagedRelease(operation: "finalize" | "mark") {
  const e = process.env,
    repo = e.GITHUB_REPOSITORY;
  const gh = (...args: string[]) =>
    execFileSync("gh", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  const get = (path: string) => JSON.parse(gh("api", path));
  const paginatedReleases = (): StagedGitHubRelease[] =>
    JSON.parse(
      gh(
        "api",
        "--paginate",
        "--slurp",
        "repos/" + repo + "/releases?per_page=100",
      ),
    ).flat();
  const api = {
    listReleases: paginatedReleases,
    updateBody: (id: number, body: string): StagedGitHubRelease =>
      JSON.parse(
        gh(
          "api",
          "--method",
          "PATCH",
          "repos/" + repo + "/releases/" + id,
          "-f",
          "body=" + body,
        ),
      ),
    release: (id: number): StagedGitHubRelease =>
      get("repos/" + repo + "/releases/" + id),
    commit: (tag: string): string =>
      get("repos/" + repo + "/commits/" + encodeURIComponent(tag)).sha,
    tagExists: (tag: string) => {
      if (!tag) return false;
      try {
        get("repos/" + repo + "/git/ref/tags/" + encodeURIComponent(tag));
        return true;
      } catch (error) {
        if (
          /HTTP 404/.test(
            String((error as { stderr?: Buffer | string }).stderr),
          )
        )
          return false;
        throw error;
      }
    },
    publish: (id: number, tag: string) => {
      const result = JSON.parse(
        gh(
          "api",
          "--method",
          "PATCH",
          "repos/" + repo + "/releases/" + id,
          "-F",
          "draft=false",
          "-f",
          "tag_name=" + tag,
        ),
      );
      if (result.draft !== false || result.tag_name !== tag)
        throw Error("Release publication not confirmed");
    },
    archive: (
      asset: ReleaseAsset,
      info: Publication,
      companionAssets?: ReleaseAsset[],
    ) => {
      const dir = mkdtempSync(join(tmpdir(), "release-archive-"));
      try {
        const download = (asset: ReleaseAsset) =>
          execFileSync(
            "gh",
            [
              "api",
              "-H",
              "Accept: application/octet-stream",
              "repos/" + repo + "/releases/assets/" + asset.id,
            ],
            { maxBuffer: 128 * 1024 * 1024 },
          );
        const file = join(dir, "package.tgz");
        const bytes = download(asset);
        writeFileSync(file, bytes);
        const digest =
          "sha256:" + createHash("sha256").update(bytes).digest("hex");
        console.log(
          "  Archive #" +
            asset.id +
            ": downloaded " +
            bytes.length +
            " bytes; expected " +
            asset.digest +
            "; calculated " +
            digest,
        );
        if (asset.digest !== digest)
          throw Error("Release archive digest mismatch");
        verifyArtifact(
          file,
          {
            type: info.artifactType ?? "npm",
            name: info.package,
            version: info.version,
            variant: info.variant,
          },
          asset.digest ?? undefined,
        );
        if (companionAssets) {
          const companions = companionAssets.filter(
            (other) => other.id !== asset.id,
          );
          if (companions.length > 1) throw Error("Ambiguous companion archive");
          for (const companion of companions) {
            if (
              companion.state !== "uploaded" ||
              companion.name !== asset.name.replace(/\.tgz$/, ".zip")
            )
              throw Error("Cannot verify companion asset: " + companion.name);
            const zip = download(companion);
            const zipDigest =
              "sha256:" + createHash("sha256").update(zip).digest("hex");
            if (zip.length !== companion.size || zipDigest !== companion.digest)
              throw Error("Companion ZIP digest or size mismatch");
            const zipPath = join(dir, "package.zip");
            writeFileSync(zipPath, zip);
            verifyNpmZip(file, zipPath);
          }
        }
        return archiveChecksums(bytes);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  };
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
    if (e.GITHUB_STEP_SUMMARY) appendFileSync(e.GITHUB_STEP_SUMMARY, report);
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
    if (e.GITHUB_STEP_SUMMARY)
      appendFileSync(e.GITHUB_STEP_SUMMARY, line + "\n");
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
