import { appendFileSync } from "node:fs";
import {
  openRepositoryPreparationPr,
  runPreparationCommand,
} from "./repository-preparation-pr.ts";
const result = openRepositoryPreparationPr(
  {
    repository: process.env.GITHUB_REPOSITORY || "",
    runId: process.env.GITHUB_RUN_ID || "",
    version: process.env.VERSION || "",
    forcePr: process.env.FORCE_PR === "true",
  },
  runPreparationCommand,
);
console.log(JSON.stringify(result));
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    result.status === "opened"
      ? "Repository review PR: " + result.url + "\n"
      : "Repository version already prepared; no PR required.\n",
  );
