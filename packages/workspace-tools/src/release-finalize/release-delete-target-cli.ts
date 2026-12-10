import { Command } from "commander";
import { appendFileSync } from "node:fs";
import {
  resolveReleaseDeleteTarget,
  releaseDeleteTargetOutputs,
} from "./release-delete-target.js";
import { serializeActionOutputs } from "../github-actions/outputs.js";

/** Resolve deletion identity and write the action output contract. */
export function createReleaseDeleteTargetCommand(): Command {
  return new Command("release-delete-target")
    .argument("<repository>")
    .argument("<query>")
    .option("--exact-only")
    .action(
      (repository: string, query: string, options: { exactOnly?: boolean }) => {
        const target = resolveReleaseDeleteTarget(
          repository,
          query,
          options.exactOnly === true,
        );
        if (target.state === "ambiguous") {
          if (process.env.GITHUB_STEP_SUMMARY)
            appendFileSync(
              process.env.GITHUB_STEP_SUMMARY,
              "## Ambiguous release search\n\n" +
                target.matches
                  .map((tag) => "- " + JSON.stringify(tag))
                  .join("\n") +
                "\n",
            );
          throw Error(
            "Release search matched " +
              target.matches.length +
              " tags. Use a more specific value.",
          );
        }
        process.stdout.write(
          serializeActionOutputs(releaseDeleteTargetOutputs(target)),
        );
      },
    );
}
