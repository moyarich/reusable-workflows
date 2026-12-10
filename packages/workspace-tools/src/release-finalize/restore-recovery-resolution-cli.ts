import { Command } from "commander";
import { appendFileSync } from "node:fs";
import { repositoryRoot } from "../workspace/workspace.js";
import { resolveRestoreRecovery } from "./restore-recovery-resolution.js";
import {
  restoreRecoveryOutputs,
  serializeRecoveryOutputs,
} from "./recovery-outputs.js";
import {
  renderRestoreMismatchReport,
  renderRestoreRecoveryReport,
} from "./recovery-report.js";

/** Resolve restore action inputs through native package functions. */
export function createRestoreRecoveryResolutionCommand(): Command {
  return new Command("restore-recovery-resolution").action(() => {
    const env = process.env;
    const matchMode = env.MATCH_MODE;
    if (matchMode !== "exact" && matchMode !== "package-json")
      throw Error("Invalid recovery match mode");
    if (!env.GITHUB_OUTPUT || !env.GITHUB_STEP_SUMMARY)
      throw Error("Missing recovery output environment");
    if (
      ![env.ACTION_DRY_RUN, env.ACTION_SKIP_FINALIZED].every(
        (value) => value === "true" || value === "false",
      )
    )
      throw Error("Invalid restore flags");
    if (
      !env.ACTION_REPOSITORY ||
      (env.GH_REPO && env.GH_REPO !== env.ACTION_REPOSITORY)
    )
      throw Error("Inconsistent restore repository");
    const outcome = resolveRestoreRecovery({
      root: repositoryRoot(),
      repository: env.ACTION_REPOSITORY,
      selector: env.PACKAGE_SELECTOR ?? "",
      source: env.RESTORE_SOURCE ?? "",
      matchMode,
      exactTag: env.EXACT_TAG ?? "",
      customTagPrefix: env.CUSTOM_TAG_PREFIX ?? "",
      dryRun: env.ACTION_DRY_RUN === "true",
      skipFinalized: env.ACTION_SKIP_FINALIZED === "true",
    });
    if (outcome.state === "mismatch") {
      appendFileSync(
        env.GITHUB_STEP_SUMMARY,
        renderRestoreMismatchReport(outcome.attempts),
      );
      throw Error("Restore source does not match any published copy");
    }
    appendFileSync(
      env.GITHUB_OUTPUT,
      serializeRecoveryOutputs(restoreRecoveryOutputs(outcome.result)),
    );
    appendFileSync(
      env.GITHUB_STEP_SUMMARY,
      renderRestoreRecoveryReport(outcome.result),
    );
  });
}
