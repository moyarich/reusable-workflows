import { Command } from "commander";
import { readFileSync } from "node:fs";
import {
  createPreparationBranch,
  pushPreparationBranch,
  createPreparationPullRequest,
  runPreparationCommand,
} from "./preparation-pr-operations.js";

/** Create the explicit preparation pull request operations command. */
export function createPreparationPrOperationsCommand(): Command {
  const program = new Command("preparation-pr-operations");
  program
    .command("branch")
    .argument("<branch>")
    .action((branch: string) => {
      createPreparationBranch(runPreparationCommand, branch);
    });
  program
    .command("push")
    .argument("<branch>")
    .argument("<message>")
    .action((branch: string, message: string) => {
      pushPreparationBranch(runPreparationCommand, branch, message);
    });
  program
    .command("open")
    .argument("<branch>")
    .argument("<title>")
    .action((branch: string, title: string) => {
      console.log(
        createPreparationPullRequest(runPreparationCommand, {
          repository: process.env.GITHUB_REPOSITORY || "",
          base: process.env.BASE || "main",
          branch,
          title,
          body: readFileSync(
            process.env.RUNNER_TEMP + "/release-preparation/pr-body.md",
            "utf8",
          ),
        }),
      );
    });
  return program;
}
