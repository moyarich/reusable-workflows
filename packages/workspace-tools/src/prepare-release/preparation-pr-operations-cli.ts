import { readFileSync } from "node:fs";
import {
  createPreparationBranch,
  pushPreparationBranch,
  createPreparationPullRequest,
  runPreparationCommand,
} from "./preparation-pr-operations.ts";
const [command, branch, value] = process.argv.slice(2);
switch (command) {
  case "branch":
    createPreparationBranch(runPreparationCommand, branch);
    break;
  case "push":
    pushPreparationBranch(runPreparationCommand, branch, value);
    break;
  case "open":
    console.log(
      createPreparationPullRequest(runPreparationCommand, {
        repository: process.env.GITHUB_REPOSITORY || "",
        base: process.env.BASE || "main",
        branch,
        title: value,
        body: readFileSync(
          process.env.RUNNER_TEMP + "/release-preparation/pr-body.md",
          "utf8",
        ),
      }),
    );
    break;
  default:
    throw Error("Unknown preparation PR operation");
}
