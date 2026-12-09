import { Command } from "commander";
import {
  inspectRecoveryRegistryState,
  evaluateRecoveryRegistryEligibility,
} from "./recovery-registry-state.js";

/** Inspect registry state without mutating packages or releases. */
export function createRecoveryRegistryStateCommand(): Command {
  return new Command("recovery-registry-state")
    .argument("<name>")
    .argument("<version>")
    .action((name: string, version: string) => {
      const state = inspectRecoveryRegistryState(
        { name, version },
        process.env.GH_TOKEN,
      );
      console.log(
        JSON.stringify({
          ...state,
          eligibility: evaluateRecoveryRegistryEligibility(state),
        }),
      );
    });
}
