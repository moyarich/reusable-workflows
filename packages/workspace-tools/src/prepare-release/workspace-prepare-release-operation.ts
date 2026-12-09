import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  loadReleasePreparationState,
  type ReleasePreparationState,
} from "./release-preparation-state.js";
import { applyReleaseFileUpdates } from "./release-file-updates.js";
import {
  planNativeRelease,
  hasChangesSinceRelease,
} from "./prepare-release.ts";
import {
  planChangesetsRelease,
  type ChangesetsPlan,
} from "./changesets-engine.ts";
import type { GitReleaseBaseline } from "./git-release-notes.js";
import {
  prepareReleaseChangelogs,
  type GeneratedReleaseChangelog,
} from "./release-changelog-preparation.js";
import {
  discoverPublishedVersions,
  PublicationLookupError,
} from "./publication-state.ts";
import semver from "semver";
import { draftPlanningPackages } from "./draft-planning-packages.ts";
import { workspacePackages, packageInfo } from "../workspace/workspace.ts";
import { execFileSync } from "node:child_process";

export interface WorkspacePrepareReleaseOptions {
  package: string;
  versionMode: "auto" | "bump" | "package-json" | "exact";
  versionBump:
    | "patch"
    | "minor"
    | "major"
    | "prepatch"
    | "preminor"
    | "premajor"
    | "prerelease";
  initialVersion: string;
  exactVersion: string;
  draftScope?: boolean;
  write?: boolean;
  manifest?: string;
  report?: string;
  changelog?: boolean;
  changelogFromGit?: boolean;
  changelogOutput: "file" | "stdout" | "json";
  changesetsState?: string;
}

/** Execute release preparation with explicit options. */
export async function planWorkspacePrepareRelease(
  values: WorkspacePrepareReleaseOptions,
  root = process.cwd(),
) {
  // Exact versions, package-json mode and prereleases retain their established resolver.
  const supportsChangesets =
    ["auto", "bump"].includes(values.versionMode) &&
    ["patch", "minor", "major"].includes(values.versionBump);
  if (!supportsChangesets && values.changesetsState)
    throw new Error(
      "Release state cannot be applied to native-only version modes",
    );
  const outputNotes = values.changelogOutput !== "file";
  if (
    values.draftScope &&
    (!supportsChangesets ||
      values.write ||
      values.package === "all" ||
      values.changesetsState ||
      values.report ||
      values.changelog ||
      values.changelogFromGit ||
      outputNotes)
  )
    throw new Error("Draft scope requires a single read-only automatic plan");
  let updates: ChangesetsPlan["updates"] = [];
  const warnings: string[] = [];
  const generatedChangelogs: GeneratedReleaseChangelog[] = [];
  let report: {
    packages: Array<{
      name: string;
      publishedVersion: string | null;
      reason: string;
      gitBaseline?: GitReleaseBaseline;
    }>;
    pending: string[];
    excludedPending: string[];
  } = { packages: [], pending: [], excludedPending: [] };
  if (values.report && !supportsChangesets)
    throw new Error(
      "Preparation diagnostics require the stable Changesets engine",
    );
  if (
    (values.changelog || values.changelogFromGit || outputNotes) &&
    !supportsChangesets
  )
    throw new Error("Changelog flags require the stable Changesets engine");
  let manifest;
  if (supportsChangesets) {
    manifest = await prepareWithChangesets();
  } else {
    const native = planNativeRelease(root, values.package, {
      mode: values.versionMode,
      bump: values.versionBump,
      initialVersion: values.initialVersion,
      exactVersion: values.exactVersion,
    });
    manifest = native.manifest;
    updates = native.updates;
  }
  return {
    manifest,
    report,
    changelogs: generatedChangelogs,
    warnings,
    updates,
  };

  async function prepareWithChangesets() {
    const state: ReleasePreparationState = values.changesetsState
      ? loadReleasePreparationState(resolve(root, values.changesetsState))
      : {};
    const eligible = workspacePackages(root).filter(
      (p) => p.manifest.private !== true,
    );
    const rootManifest = JSON.parse(
      readFileSync(resolve(root, "package.json"), "utf8"),
    );
    if (rootManifest.private !== true) eligible.unshift(packageInfo(root, "."));
    const selected =
      values.package === "all"
        ? eligible.filter((p) => hasChangesSinceRelease(root, p))
        : eligible.filter((p) =>
            [
              p.directory,
              p.manifest.name,
              p.directory.split("/").at(-1),
            ].includes(values.package),
          );
    if (!selected.length && values.package !== "all")
      throw new Error("No publishable package matches " + values.package);
    if (!selected.length && !Object.keys(state.approvedTargets ?? {}).length)
      return { schemaVersion: 1, packages: [], changedFiles: [] };
    const planningPackages = values.draftScope
      ? draftPlanningPackages(eligible, selected)
      : eligible;
    let publishedVersions;
    try {
      publishedVersions =
        state.publishedVersions ??
        discoverPublishedVersions(
          root,
          values.draftScope
            ? [
                ...selected,
                ...planningPackages.filter((p) => !selected.includes(p)),
              ]
            : planningPackages,
        );
    } catch (error) {
      // A provisional draft is not evidence of publication. Only the selected
      // untagged target may use this path; preparation and writes remain strict.
      const target = selected[0];
      if (
        !values.draftScope ||
        values.versionMode !== "auto" ||
        selected.length !== 1 ||
        !(error instanceof PublicationLookupError) ||
        !error.notFound ||
        error.packageName !== target.manifest.name
      )
        throw error;
      const prefixes = [target.manifest.name + "@", target.directory + "@"];
      if (target.directory === ".") prefixes.push("v");
      const tags = execFileSync(
        "git",
        ["tag", "--list", ...prefixes.map((p) => p + "*")],
        {
          cwd: root,
          encoding: "utf8",
        },
      ).trim();
      const current = target.manifest.version;
      const initial = values.initialVersion;
      if (
        tags ||
        !semver.valid(current) ||
        semver.prerelease(current) ||
        !semver.valid(initial) ||
        semver.prerelease(initial)
      )
        throw error;
      const version = semver.gt(current, initial) ? current : initial;
      warnings.push(
        "::warning::Registry publication state is unverified for " +
          target.manifest.name +
          "; proposing a provisional draft only. Verify publication before preparation.",
      );
      return {
        schemaVersion: 1,
        packages: [
          {
            name: target.manifest.name,
            directory: target.directory,
            currentVersion: current,
            version,
          },
        ],
        changedFiles: [],
      };
    }
    if (
      (values.versionMode !== "auto" && values.versionMode !== "bump") ||
      (values.versionBump !== "patch" &&
        values.versionBump !== "minor" &&
        values.versionBump !== "major")
    )
      throw new Error("Changesets requires stable auto/bump modes");
    const allChangelogs =
      values.changelog || values.changelogFromGit || outputNotes;
    const plan = await planChangesetsRelease(root, planningPackages, selected, {
      mode: values.versionMode,
      bump: values.versionBump,
      initialVersion: values.initialVersion,
      publishedVersions,
      approvedTargets: state.approvedTargets,
      generateDependencyNotes: allChangelogs || state.changelogs !== undefined,
    });
    const selectedNames = new Set(selected.map((p) => p.manifest.name));
    const approved = state.approvedTargets ?? {};
    const preparedNotes = prepareReleaseChangelogs(
      root,
      plan,
      publishedVersions,
      {
        all: allChangelogs,
        fromGit: values.changelogFromGit,
        outputNotes,
        changelogs: state.changelogs,
      },
    );
    generatedChangelogs.push(...preparedNotes.changelogs);
    plan.updates.push(...preparedNotes.updates);
    const baselines = preparedNotes.baselines;
    if (values.write) {
      const excluded = new Set(state.excludedPending ?? []);
      const unresolved = plan.pending.filter((name) => !excluded.has(name));
      if (unresolved.length)
        throw new Error(
          "Review pending packages before writing: " + unresolved.join(", "),
        );
    }
    updates = plan.updates;
    report = {
      packages: plan.packages.map((pkg) => ({
        name: pkg.name,
        publishedVersion: publishedVersions[pkg.name],
        reason: selectedNames.has(pkg.name)
          ? "selected"
          : Object.hasOwn(approved, pkg.name)
            ? "approved target"
            : "dependency propagation",
        ...(baselines.has(pkg.name)
          ? { gitBaseline: baselines.get(pkg.name) }
          : {}),
      })),
      pending: plan.pending,
      excludedPending: plan.pending.filter((name) =>
        (state.excludedPending ?? []).includes(name),
      ),
    };
    return {
      schemaVersion: 1,
      packages: plan.packages,
      changedFiles: plan.updates.map((u) => u.file),
      pending: plan.pending,
    };
  }
}

/** Plan and optionally apply a release using the shared transactional writer. */
export async function runWorkspacePrepareRelease(
  values: WorkspacePrepareReleaseOptions,
  root = process.cwd(),
) {
  const plan = await planWorkspacePrepareRelease(values, root);
  if (values.write) applyWorkspaceReleasePlan(root, plan);
  const { updates, ...result } = plan;
  return result;
}

/** Apply a reviewed workspace plan only when all pending packages are resolved. */
export function applyWorkspaceReleasePlan(
  root: string,
  plan: Awaited<ReturnType<typeof planWorkspacePrepareRelease>>,
): void {
  if (plan.warnings.length)
    throw new Error("Cannot apply provisional release plan");
  const excluded = new Set(plan.report.excludedPending);
  const unresolved = plan.report.pending.filter((name) => !excluded.has(name));
  if (unresolved.length)
    throw new Error(
      "Review pending packages before writing: " + unresolved.join(", "),
    );
  applyReleaseFileUpdates(root, plan.updates);
}
