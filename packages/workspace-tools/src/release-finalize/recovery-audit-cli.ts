import { Argument, Command } from "commander";
import { appendFileSync, writeFileSync } from "node:fs";
import {
  createRecoveryBeforeSnapshot,
  observeRecoveryAudit,
  type RecoveryAuditOperation,
} from "./recovery-audit.js";
import {
  renderRecoveryBeforeAudit,
  renderRecoveryAfterAudit,
} from "./recovery-audit-report.js";

/** Capture recovery artifacts and summaries using the shared API transport. */
export function createRecoveryAuditCommand(): Command {
  return new Command("recovery-audit")
    .addArgument(new Argument("<phase>").choices(["before", "after"]))
    .argument("<repository>")
    .argument("<tag>")
    .addArgument(new Argument("<operation>").choices(["reset", "restore"]))
    .option("--dry-run <value>", "Preview state", "true")
    .option("--resolve-result <value>", "Resolution result", "unknown")
    .action(
      (
        phase: "before" | "after",
        repository: string,
        tag: string,
        operation: RecoveryAuditOperation,
        options: { dryRun: string; resolveResult: string },
      ) => {
        const observation = observeRecoveryAudit(repository, tag);
        const summary = process.env.GITHUB_STEP_SUMMARY;
        if (phase === "before") {
          const snapshot = createRecoveryBeforeSnapshot(observation);
          writeFileSync(
            "before.json",
            JSON.stringify(snapshot, null, 2) + "\n",
          );
          if (summary && operation === "restore")
            appendFileSync(summary, renderRecoveryBeforeAudit(snapshot));
        } else {
          const { snapshot, warnings } = observation;
          writeFileSync("after.json", JSON.stringify(snapshot, null, 2) + "\n");
          if (summary)
            appendFileSync(
              summary,
              renderRecoveryAfterAudit(
                snapshot,
                operation,
                options.dryRun === "true",
                options.resolveResult,
              ),
            );
          for (const warning of warnings)
            console.warn("::warning::" + warning.replace(/[\r\n]/g, " "));
        }
      },
    );
}
