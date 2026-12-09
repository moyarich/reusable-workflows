import { Argument, Command } from "commander";
import { readFileSync } from "node:fs";
import {
  renderRecoveryRegistryReport,
  renderResetBlockedReport,
  renderRestoreMismatchReport,
  renderRestoreRecoveryReport,
} from "./recovery-report.js";

/** Render recovery summaries from structured input on stdin. */
export function createRecoveryReportCommand(): Command {
  return new Command("recovery-report")
    .addArgument(
      new Argument("<report>").choices([
        "reset-registry",
        "reset-blocked",
        "restore-mismatch",
        "restore",
      ]),
    )
    .action((report: string) => {
      if (report === "reset-blocked") {
        process.stdout.write(renderResetBlockedReport());
        return;
      }
      const input = JSON.parse(readFileSync(0, "utf8"));
      const output =
        report === "reset-registry"
          ? renderRecoveryRegistryReport(input, true)
          : report === "restore-mismatch"
            ? renderRestoreMismatchReport(input)
            : renderRestoreRecoveryReport(input);
      process.stdout.write(output);
    });
}
