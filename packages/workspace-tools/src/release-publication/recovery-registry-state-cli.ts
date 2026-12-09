import { Command } from "commander";
import { inspectRecoveryRegistryState } from "./recovery-registry-state.js";

/** Inspect registry state without mutating packages or releases. */
export function createRecoveryRegistryStateCommand(): Command {
  return new Command("recovery-registry-state")
    .argument("<name>")
    .argument("<version>")
    .action((name: string, version: string) => {
      console.log(
        JSON.stringify(
          inspectRecoveryRegistryState({ name, version }, process.env.GH_TOKEN),
        ),
      );
    });
}
