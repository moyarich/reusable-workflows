import { Command, Option } from "commander";
import {
  runWorkspacePrepareRelease,
  type WorkspacePrepareReleaseOptions,
} from "./workspace-prepare-release-operation.js";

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
    .action((values: WorkspacePrepareReleaseOptions) =>
      runWorkspacePrepareRelease(values),
    );
}
