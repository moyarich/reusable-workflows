import { Argument, Command } from "commander";
import { readFileSync } from "node:fs";
import {
  renderReleaseDeleteReport,
  readReleaseDeleteReportEnv,
} from "./release-delete-report.js";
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
        "delete",
      ]),
    )
    .action((report: string) => {
      if (report === "reset-blocked") {
        process.stdout.write(renderResetBlockedReport());
        return;
      }
      if (report === "delete") {
        process.stdout.write(
          renderReleaseDeleteReport(readReleaseDeleteReportEnv(process.env)),
        );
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
