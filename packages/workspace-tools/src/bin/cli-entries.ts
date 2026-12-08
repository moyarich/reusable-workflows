/** Executable root Commander CLI entrypoint. */

import { Command } from "commander";
import { runSelection as runCheckDistAction } from "../check-dist/select.js";
import { runCopyAction } from "../copy-files-to-another-repository/copy-files.js";
import { runAction as runReleaseDraftSyncAction } from "../release-draft-sync/release-draft-sync.js";
import { runAction as runValidateReleaseIdentityAction } from "../validate-release-identity/validate-release-identity.js";
import { runVerifyWorkflowRunsAction } from "../verify-workflow-runs/verify-workflow-runs.js";
import { runWorkflowDispatchAction } from "../workflow-dispatch/workflow-dispatch.js";
import { resolveWorkspaces } from "../workspace/resolve-workspaces/index.js";
import { createValidateSchemaCommand } from "../validate-schema/validate-schema-command.js";

import { createWorkspaceSourceCommand } from "../setup-workspace-tools/workspace-source-command.js";
import { createBrowserCommand } from "../browser-extension-publish/browser-extension-publish-command.js";
import { createReleaseValidateCommand } from "../release-draft-sync/release-validate-command.js";

import { createSetupWorkspaceToolsCommand } from "../setup-workspace-tools/setup-workspace-tools-command.js";
import { createCopyWorkflowCommand } from "../copy-workflows/copy-workflows-command.js";
import { createSyncCopyWorkflowChoicesCommand } from "../copy-workflows/sync-copy-workflow-choices-command.js";
import { createSyncWorkflowChoicesCommand } from "../sync/sync-workflow-choices-command.js";
import { createSyncReleaseChoicesCommand } from "../sync/sync-release-choices-command.js";

import { createSyncReleaseSummaryCommand } from "../sync/sync-release-summary-command.js";

/** Construct a fresh root CLI with all supported subcommands. */
export function createRootCliCommand(): Command {
  const program = new Command()
    .name("workspace-tools")
    .description("Workspace Tools command-line utilities");
  program.addCommand(createValidateSchemaCommand());
  program.addCommand(createWorkspaceSourceCommand());
  program.addCommand(createReleaseValidateCommand());
  program.addCommand(createBrowserCommand());
  program.addCommand(createSetupWorkspaceToolsCommand());
  program.addCommand(createCopyWorkflowCommand());
  program.addCommand(createSyncCopyWorkflowChoicesCommand());
  program.addCommand(createSyncWorkflowChoicesCommand());
  program.addCommand(createSyncReleaseChoicesCommand());
  program.addCommand(createSyncReleaseSummaryCommand());
  program.command("check-dist").action(() => runCheckDistAction());
  program
    .command("copy-files-to-another-repository")
    .action(() => runCopyAction());
  program
    .command("release-draft-sync")
    .action(() => runReleaseDraftSyncAction());
  program
    .command("validate-release-identity")
    .action(() => runValidateReleaseIdentityAction());
  program
    .command("verify-workflow-runs")
    .action(() => runVerifyWorkflowRunsAction());
  program
    .command("workflow-dispatch")
    .action(() => runWorkflowDispatchAction());
  program
    .command("resolve-workspaces")
    .option("--cwd <path>")
    .option("--package <selector>", "Workspace selector", "all")
    .option("--range <range>", "Dependency range", "caret")
    .option("--output <file>", "Report file", "resolve-workspaces.json")
    .option("--write", "Update manifests")
    .action(async (options) => {
      const report = await resolveWorkspaces({
        cwd: options.cwd,
        packageSelector: options.package,
        range: options.range,
        output: options.output,
        write: options.write,
      });
      console.log(JSON.stringify(report, null, 2));
    });
  return program;
}

await createRootCliCommand().parseAsync();
