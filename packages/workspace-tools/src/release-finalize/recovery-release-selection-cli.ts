import { readStdin } from "../cli/stdin.js";
import { Command, Argument } from "commander";
import { selectRecoveryRelease } from "./recovery-release-selection.js";

/** Resolve recovery release records and Git tags supplied on stdin. */
export function createRecoveryReleaseSelectionCommand(): Command {
  return new Command("recovery-release-selection")
    .argument("<tag>")
    .addArgument(
      new Argument("<match-mode>").choices(["exact", "package-json"]),
    )
    .action(async (tag: string, matchMode: "exact" | "package-json") => {
      const { releases, tags } = JSON.parse(await readStdin());
      if (
        !Array.isArray(releases) ||
        !Array.isArray(tags) ||
        tags.some((tag) => typeof tag !== "string")
      )
        throw new Error("Invalid recovery release inventory");
      console.log(
        JSON.stringify(selectRecoveryRelease(releases, tags, tag, matchMode)),
      );
    });
}
