import { Command } from "commander";
import { appendFileSync } from "node:fs";
import { repositoryRoot } from "../workspace/workspace.js";
import {
  readRecoveryActionInput,
  requireRecoveryBoolean,
} from "./recovery-input.js";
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
    const { input, output, summary } = readRecoveryActionInput(
      env,
      repositoryRoot(),
    );
    const outcome = resolveRestoreRecovery({
      ...input,
      source: env.RESTORE_SOURCE ?? "",
      skipFinalized: requireRecoveryBoolean(
        env.ACTION_SKIP_FINALIZED,
        "skip-finalized",
      ),
    });
    if (outcome.state === "mismatch") {
      appendFileSync(summary, renderRestoreMismatchReport(outcome.attempts));
      throw Error("Restore source does not match any published copy");
    }
    appendFileSync(
      output,
      serializeRecoveryOutputs(restoreRecoveryOutputs(outcome.result)),
    );
    appendFileSync(summary, renderRestoreRecoveryReport(outcome.result));
  });
}
