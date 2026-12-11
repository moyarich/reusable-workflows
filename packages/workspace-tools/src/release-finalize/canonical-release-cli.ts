import { readStdin } from "../cli/stdin.js";
import { Command } from "commander";
import { findCanonicalRelease } from "./find-canonical-release.js";

/** Create the canonical release lookup command. */
export function createFindCanonicalReleaseCommand(): Command {
  return new Command("find-canonical-release")
    .description("Find the canonical release in JSON records read from stdin")
    .argument("<tag>", "Canonical release tag")
    .action(async (tag: string) => {
      const release = findCanonicalRelease(
        JSON.parse(await readStdin()),
        tag,
      );
      if (release) console.log(JSON.stringify(release));
    });
}
