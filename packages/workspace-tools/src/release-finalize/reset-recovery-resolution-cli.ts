import { Command } from "commander";
import { appendFileSync } from "node:fs";
import { repositoryRoot } from "../workspace/workspace.js";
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
    const matchMode = env.MATCH_MODE;
    if (matchMode !== "exact" && matchMode !== "package-json")
      throw Error("Invalid recovery match mode");
    if (!env.GITHUB_OUTPUT || !env.GITHUB_STEP_SUMMARY)
      throw Error("Missing recovery output environment");
    if (env.ACTION_DRY_RUN !== "true" && env.ACTION_DRY_RUN !== "false")
      throw Error("Invalid reset dry-run flag");
    if (
      !env.ACTION_REPOSITORY ||
      (env.GH_REPO && env.GH_REPO !== env.ACTION_REPOSITORY)
    )
      throw Error("Inconsistent reset repository");
    const dryRun = env.ACTION_DRY_RUN === "true";
    const outcome = resolveResetRecovery({
      root: repositoryRoot(),
      repository: env.ACTION_REPOSITORY,
      selector: env.PACKAGE_SELECTOR ?? "",
      matchMode,
      exactTag: env.EXACT_TAG ?? "",
      customTagPrefix: env.CUSTOM_TAG_PREFIX ?? "",
      dryRun,
    });
    appendFileSync(
      env.GITHUB_STEP_SUMMARY,
      renderRecoveryRegistryReport(outcome.registry, true),
    );
    if (outcome.state === "blocked") {
      if (!dryRun)
        throw Error(
          "Reset cannot unpublish a version already distributed through a package registry. Publish a newer version instead.",
        );
      appendFileSync(
        env.GITHUB_OUTPUT,
        serializeRecoveryOutputs({ blocked: "true" }),
      );
      appendFileSync(env.GITHUB_STEP_SUMMARY, renderResetBlockedReport());
      return;
    }
    appendFileSync(
      env.GITHUB_OUTPUT,
      serializeRecoveryOutputs({
        blocked: "false",
        ...resetRecoveryOutputs(outcome.result),
      }),
    );
  });
}
