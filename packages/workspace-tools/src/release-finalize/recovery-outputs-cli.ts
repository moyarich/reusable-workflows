import { Argument, Command } from "commander";
import { readFileSync } from "node:fs";
import {
  resetRecoveryOutputs,
  restoreRecoveryOutputs,
  serializeRecoveryOutputs,
} from "./recovery-outputs.js";

/** Convert a structured recovery resolution into GitHub action outputs. */
export function createRecoveryOutputsCommand(): Command {
  return new Command("recovery-outputs")
    .addArgument(new Argument("<operation>").choices(["reset", "restore"]))
    .action((operation: "reset" | "restore") => {
      const input = JSON.parse(readFileSync(0, "utf8"));
      process.stdout.write(
        serializeRecoveryOutputs(
          operation === "reset"
            ? resetRecoveryOutputs(input)
            : restoreRecoveryOutputs(input),
        ),
      );
    });
}
