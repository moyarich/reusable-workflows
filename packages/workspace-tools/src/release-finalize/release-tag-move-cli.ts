import { Command } from "commander";
import { appendFileSync } from "node:fs";
import {
  createReleaseTagMoveApi,
  executeReleaseTagMove,
} from "./release-tag-move.js";
import { escapeRecoveryAuditCell } from "./recovery-audit-report.js";

/** Move a tag using the native package command. */
export function createReleaseTagMoveCommand(): Command {
  return new Command("release-tag-move")
    .argument("<repository>")
    .argument("<tag>")
    .argument("<commit>")
    .option("--dry-run <value>", "Preview only", "true")
    .option(
      "--require-branch-head <value>",
      "Require the checked-out branch head",
      "false",
    )
    .action(
      (
        repository: string,
        tag: string,
        commit: string,
        options: { dryRun: string; requireBranchHead: string },
      ) => {
        if (
          ![options.dryRun, options.requireBranchHead].every((value) =>
            ["true", "false"].includes(value),
          )
        )
          throw Error("Invalid tag movement flags");
        const result = executeReleaseTagMove(
          createReleaseTagMoveApi(repository),
          {
            tag,
            commit,
            dryRun: options.dryRun === "true",
            requireBranchHead: options.requireBranchHead === "true",
          },
        );
        if (process.env.GITHUB_STEP_SUMMARY)
          appendFileSync(
            process.env.GITHUB_STEP_SUMMARY,
            [
              "## Release tag",
              "",
              "| Setting | Value |",
              "| --- | --- |",
              "| Tag | " + escapeRecoveryAuditCell(tag) + " |",
              "| Previous commit | " + (result.previous || "missing") + " |",
              "| Requested commit | " + result.commit + " |",
              "| Dry run | " + result.dryRun + " |",
              "",
            ].join("\n"),
          );
        console.log(
          result.dryRun
            ? "Preview only. No tag changes were made."
            : "Release tag movement verified.",
        );
      },
    );
}
