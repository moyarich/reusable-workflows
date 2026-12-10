import { Command } from "commander";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { planApprovedRelease } from "./workspace-approved-release.js";

/** Construct the approved workspace release executable without running it. */
export function createWorkspaceApprovedReleaseCommand(): Command {
  return new Command("workspace-approved-release")
    .requiredOption("--root <path>")
    .requiredOption("--manifest <path>")
    .requiredOption("--expected-sha <sha>")
    .action(
      (options: { root: string; manifest: string; expectedSha: string }) => {
        const root = resolve(options.root);
        const manifest = JSON.parse(
          readFileSync(resolve(root, options.manifest), "utf8"),
        );
        if (!/^[0-9a-f]{40}$/.test(options.expectedSha))
          throw new Error("Expected exact 40-character merged commit SHA");
        const actual = execFileSync("git", ["rev-parse", "HEAD"], {
          cwd: root,
          encoding: "utf8",
        }).trim();
        if (actual !== options.expectedSha)
          throw new Error(
            "Checked-out SHA does not match merged release PR: " + actual,
          );
        process.stdout.write(
          JSON.stringify({
            sha: actual,
            ...planApprovedRelease(root, manifest),
          }) + "\n",
        );
      },
    );
}
