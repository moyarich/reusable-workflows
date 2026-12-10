import { Command } from "commander";
import { appendFileSync } from "node:fs";
import { repositoryRoot } from "../workspace/workspace.js";
import { readRecoveryActionInput } from "./recovery-input.js";
import { resolveResetRecovery } from "./reset-recovery-resolution.js";
import {
  resetRecoveryOutputs,
  serializeRecoveryOutputs,
} from "./recovery-outputs.js";
import {
  renderRecoveryRegistryReport,
  renderResetBlockedReport,
} from "./recovery-report.js";

/** Resolve reset action inputs using the installed package. */
export function createResetRecoveryResolutionCommand(): Command {
  return new Command("reset-recovery-resolution").action(() => {
    const env = process.env;
    const { input, output, summary } = readRecoveryActionInput(
      env,
      repositoryRoot(),
    );
    const outcome = resolveResetRecovery(input);
    const dryRun = input.dryRun;
    appendFileSync(
      summary,
      renderRecoveryRegistryReport(outcome.registry, true),
    );
    if (outcome.state === "blocked") {
      if (!dryRun)
        throw Error(
          "Reset cannot unpublish a version already distributed through a package registry. Publish a newer version instead.",
        );
      appendFileSync(output, serializeRecoveryOutputs({ blocked: "true" }));
      appendFileSync(summary, renderResetBlockedReport());
      return;
    }
    appendFileSync(
      output,
      serializeRecoveryOutputs({
        blocked: "false",
        ...resetRecoveryOutputs(outcome.result),
      }),
    );
  });
}
