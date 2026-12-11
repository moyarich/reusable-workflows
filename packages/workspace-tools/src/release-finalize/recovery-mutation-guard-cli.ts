import { readStdin } from "../cli/stdin.js";
import { Command } from "commander";
import { verifyRecoveryMutation } from "./recovery-mutation-guard.js";

/** Verify live release records supplied on stdin before recovery writes. */
export function createRecoveryMutationGuardCommand(): Command {
  return new Command("recovery-mutation-guard")
    .argument("<tag>")
    .argument("[expected-id]")
    .option("--require-draft")
    .action(
      async (
        tag: string,
        expectedId: string | undefined,
        options: { requireDraft?: boolean },
      ) => {
        const records = JSON.parse(await readStdin());
        console.log(
          JSON.stringify(
            verifyRecoveryMutation(records, tag, {
              expectedId,
              requireDraft: options.requireDraft,
            }),
          ),
        );
      },
    );
}
