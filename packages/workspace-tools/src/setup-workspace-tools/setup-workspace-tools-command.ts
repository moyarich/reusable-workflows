/** Commander-powered CLI command and feature implementation. @module */
import { Command } from "commander";
import { appendFileSync } from "node:fs";
import { resolveSetupOutputs } from "./setup-workspace-tools.js";

export function createSetupWorkspaceToolsCommand(): Command {
  return new Command()
    .name("setup-workspace-tools")
    .requiredOption(
      "--workspace-tools-source <source>",
      "npm source or checkout reference",
    )
    .option("--mode <mode>", "resolve | bin-dir", "resolve")
    .option(
      "--workspace <path>",
      "GitHub workspace",
      process.env.GITHUB_WORKSPACE,
    )
    .option(
      "--runner-temp <path>",
      "GitHub runner temporary directory",
      process.env.RUNNER_TEMP,
    )
    .option("--release-bin <path>", "Resolved workspace-release executable")
    .option(
      "--github-output <path>",
      "GitHub Actions output file",
      process.env.GITHUB_OUTPUT,
    )
    .action((opts) => {
      const entries = resolveSetupOutputs(opts);
      if (opts.githubOutput)
        appendFileSync(
          opts.githubOutput,
          Object.entries(entries)
            .map(([key, value]) => `${key}=${value}\n`)
            .join(""),
        );
      else process.stdout.write(JSON.stringify(entries) + "\n");
    });
}

//======================================

/** Invoke the Workspace Tools setup CLI explicitly. */
export async function runSetupWorkspaceToolsCli(
  argv: string[] = process.argv,
): Promise<void> {
  await createSetupWorkspaceToolsCommand().parseAsync(argv);
}
