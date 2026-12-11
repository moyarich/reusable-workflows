import { readStdin } from "../cli/stdin.js";
import { Command, Argument } from "commander";
import { prepareRecoveryReleaseBackup } from "./recovery-release-backup.js";

/** Prepare recovery backup metadata from a release record on stdin. */
export function createRecoveryReleaseBackupCommand(): Command {
  return new Command("recovery-release-backup")
    .argument("<tag>")
    .addArgument(new Argument("<operation>").choices(["reset", "restore"]))
    .option("--dry-run")
    .option("--skip-finalized")
    .action(
      async (
        tag: string,
        operation: "reset" | "restore",
        options: { dryRun?: boolean; skipFinalized?: boolean },
      ) => {
        const release = JSON.parse(await readStdin());
        console.log(
          JSON.stringify(
            prepareRecoveryReleaseBackup(
              release,
              tag,
              operation,
              options.dryRun === true,
              options.skipFinalized === true,
            ),
          ),
        );
      },
    );
}
