/** Executable root Commander CLI entrypoint. */

import { Command } from "commander";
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
  return program;
}

await createRootCliCommand().parseAsync();
