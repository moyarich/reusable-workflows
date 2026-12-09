import { Command, Option } from "commander";
import { existsSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { prepareRelease, hasChangesSinceRelease } from "./prepare-release.ts";
import { planChangesetsRelease } from "./changesets-engine.ts";
import { gitReleaseNotes } from "./git-release-notes.ts";
import { githubReleaseNotes } from "./github-release-notes.ts";
import {
  finalizeChangelog,
  releaseChangelogEntry,
} from "./keep-a-changelog.ts";
import {
  discoverPublishedVersions,
  PublicationLookupError,
} from "./publication-state.ts";
import semver from "semver";
import { draftPlanningPackages } from "./draft-planning-packages.ts";
import { workspacePackages, packageInfo } from "../workspace/workspace.ts";
import { execFileSync } from "node:child_process";
/** Construct the release preparation command without running it. */
export function createWorkspacePrepareReleaseCommand(): Command {
  return new Command("workspace-prepare-release")
    .requiredOption(
      "--package <selector>",
      "Publishable workspace name/directory or all",
    )
    .addOption(
      new Option("--version-mode <mode>")
        .choices(["auto", "bump", "package-json", "exact"])
        .default("auto"),
    )
    .addOption(
      new Option("--version-bump <bump>")
        .choices([
          "patch",
          "minor",
          "major",
          "prepatch",
          "preminor",
          "premajor",
          "prerelease",
        ])
        .default("patch"),
    )
    .option("--initial-version <version>", "Initial release version", "0.1.0")
    .option("--exact-version <version>", "Exact release version", "")
    .option("--draft-scope", "Preview only the selected dependency component")
    .option(
      "--write",
      "Write manifests and package-lock.json; otherwise preview",
    )
    .option("--manifest <path>", "Write release manifest JSON")
    .option(
      "--report <path>",
      "Write separate stable Changesets preparation diagnostics JSON",
    )
    .addOption(
      new Option(
        "--engine <engine>",
        "Deprecated: internal planner is selected automatically",
      )
        .choices(["native", "changesets"])
        .hideHelp(),
    )
    .option("--changelog", "Finalize changelogs for all planned releases")
    .option(
      "--changelog-from-git",
      "Include package-scoped Git commit notes (implies --changelog)",
    )
    .addOption(
      new Option(
        "--changelog-output <mode>",
        "Changelog destination (file, Markdown stdout, or JSON)",
      )
        .choices(["file", "stdout", "json"])
        .default("file"),
    )
    .option(
      "--changesets-state <path>",
      "Optional verified publication state and approvedTargets/excludedPending/changelogs",
    )
    .action(async (values) => {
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
        throw new Error(
          "Draft scope requires a single read-only automatic plan",
        );
      const generatedChangelogs = [];
      let report = { packages: [], pending: [], excludedPending: [] };
      if (values.report && !supportsChangesets)
        throw new Error(
          "Preparation diagnostics require the stable Changesets engine",
        );
      if (
        (values.changelog || values.changelogFromGit || outputNotes) &&
        !supportsChangesets
      )
        throw new Error("Changelog flags require the stable Changesets engine");
      const result = supportsChangesets
        ? await prepareWithChangesets()
        : prepareRelease(
            process.cwd(),
            values.package,
            {
              mode: values.versionMode,
              bump: values.versionBump,
              initialVersion: values.initialVersion,
              exactVersion: values.exactVersion,
            },
            values.write === true,
          );
      if (values.manifest)
        writeFileSync(
          resolve(values.manifest),
          JSON.stringify(result, null, 2) + "\n",
        );
      if (values.report)
        writeFileSync(
          resolve(values.report),
          JSON.stringify(report, null, 2) + "\n",
        );
      if (values.changelogOutput === "stdout") {
        process.stdout.write(
          generatedChangelogs
            .map(
              ({ name, markdown }) => "# " + name + "\n\n" + markdown.trimEnd(),
            )
            .join("\n\n") + (generatedChangelogs.length ? "\n" : ""),
        );
      } else if (values.changelogOutput === "json") {
        console.log(
          JSON.stringify(
            { ...result, changelogs: generatedChangelogs },
            null,
            2,
          ),
        );
      } else {
        console.log(JSON.stringify(result, null, 2));
      }

      async function prepareWithChangesets() {
        const root = process.cwd();
        const state = values.changesetsState
          ? JSON.parse(readFileSync(resolve(values.changesetsState), "utf8"))
          : {};
        if (!state || typeof state !== "object" || Array.isArray(state))
          throw new Error("Invalid release state");
        const eligible = workspacePackages(root).filter(
          (p) => p.manifest.private !== true,
        );
        const rootManifest = JSON.parse(
          readFileSync(resolve(root, "package.json"), "utf8"),
        );
        if (rootManifest.private !== true)
          eligible.unshift(packageInfo(root, "."));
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
        if (
          !selected.length &&
          !Object.keys(state.approvedTargets ?? {}).length
        )
          return { schemaVersion: 1, packages: [], changedFiles: [] };
        const planningPackages = values.draftScope
          ? draftPlanningPackages(eligible, selected)
          : eligible;
        let publishedVersions;
        try {
          publishedVersions = Object.hasOwn(state, "publishedVersions")
            ? state.publishedVersions
            : discoverPublishedVersions(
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
          console.error(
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
        const allChangelogs =
          values.changelog || values.changelogFromGit || outputNotes;
        const plan = await planChangesetsRelease(
          root,
          planningPackages,
          selected,
          {
            mode: values.versionMode,
            bump: values.versionBump,
            initialVersion: values.initialVersion,
            publishedVersions,
            approvedTargets: state.approvedTargets,
            generateDependencyNotes:
              allChangelogs || state.changelogs !== undefined,
          },
        );
        const selectedNames = new Set(selected.map((p) => p.manifest.name));
        const approved = state.approvedTargets ?? {};
        const baselines = new Map();
        // Changelog preparation is explicitly enabled by the supplied state.
        // Existing consumers keep the manifest-only behavior.
        if (allChangelogs || state.changelogs !== undefined) {
          const changelogs =
            state.changelogs === undefined ? {} : state.changelogs;
          if (
            !changelogs ||
            typeof changelogs !== "object" ||
            Array.isArray(changelogs)
          )
            throw new Error("Invalid changelog state");
          const releaseNames = new Set(plan.packages.map((p) => p.name));
          for (const name of Object.keys(changelogs)) {
            if (!releaseNames.has(name))
              throw new Error(
                "Changelog requested for package outside release plan: " + name,
              );
          }
          for (const pkg of plan.packages) {
            if (!allChangelogs && !Object.hasOwn(changelogs, pkg.name))
              continue;
            const entry = Object.hasOwn(changelogs, pkg.name)
              ? changelogs[pkg.name]
              : {};
            if (
              !entry ||
              typeof entry !== "object" ||
              (entry.notes !== undefined && typeof entry.notes !== "string")
            )
              throw new Error("Invalid reviewed changelog notes: " + pkg.name);
            const file = resolve(root, pkg.directory, "CHANGELOG.md");
            const original = existsSync(file) ? readFileSync(file, "utf8") : "";
            const gitNotes = () =>
              gitReleaseNotes(
                root,
                pkg,
                publishedVersions[pkg.name],
                (baseline) => baselines.set(pkg.name, baseline),
              );
            const dependencyNotes = plan.dependencyNotes[pkg.name];
            const combine = (...notes) => notes.filter(Boolean).join("\n\n");
            const finalize = (notes) =>
              finalizeChangelog(original, pkg.version, notes, entry.links);
            const draft = githubReleaseNotes(root, pkg, null, "draft");
            let sourceNotes = combine(
              entry.notes,
              draft,
              values.changelogFromGit ? gitNotes() : "",
            );
            let content;
            try {
              content = finalize(sourceNotes);
            } catch (error) {
              if (
                !(error instanceof Error) ||
                error.message !== "No release notes"
              )
                throw error;
              // Offline callers with dependency notes need not have a Git history.
              if (
                (process.env.GITHUB_REPOSITORY && process.env.GH_TOKEN) ||
                !dependencyNotes
              ) {
                const commits = gitNotes();
                const prs = githubReleaseNotes(
                  root,
                  pkg,
                  baselines.get(pkg.name),
                  "prs",
                );
                sourceNotes = prs || commits;
              }
              if (!sourceNotes && !dependencyNotes)
                throw new Error(
                  "Missing release notes: " + pkg.name + "@" + pkg.version,
                  { cause: error },
                );
            }
            if (!content || dependencyNotes)
              content = finalize(combine(sourceNotes, dependencyNotes));
            if (outputNotes) {
              generatedChangelogs.push({
                name: pkg.name,
                version: pkg.version,
                ...releaseChangelogEntry(content, pkg.version),
              });
            } else if (content !== original) {
              plan.updates.push({ file, content });
            }
          }
        }
        if (values.write) {
          const excluded = new Set(state.excludedPending ?? []);
          const unresolved = plan.pending.filter((name) => !excluded.has(name));
          if (unresolved.length)
            throw new Error(
              "Review pending packages before writing: " +
                unresolved.join(", "),
            );
          const lock = resolve(root, "package-lock.json");
          const originals = new Map(
            plan.updates.map(({ file }) => [
              file,
              existsSync(file) ? readFileSync(file) : null,
            ]),
          );
          const originalLock = existsSync(lock) ? readFileSync(lock) : null;
          try {
            for (const { file, content } of plan.updates)
              writeFileSync(file, content);
            if (
              plan.updates.some(
                ({ file }) =>
                  file.endsWith("/package.json") ||
                  file.endsWith("\\package.json"),
              )
            )
              execFileSync(
                "npm",
                [
                  "install",
                  "--package-lock-only",
                  "--ignore-scripts",
                  "--no-audit",
                  "--no-fund",
                ],
                { cwd: root, stdio: ["ignore", "pipe", "inherit"] },
              );
          } catch (error) {
            for (const [file, content] of originals) {
              if (content === null) rmSync(file, { force: true });
              else writeFileSync(file, content);
            }
            if (originalLock) writeFileSync(lock, originalLock);
            else rmSync(lock, { force: true });
            throw error;
          }
        }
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
    });
}
