/** Executable root Commander CLI entrypoint. */

import { Command } from "commander";
import { createPackageReleaseIdentityCommand } from "../release-identity/package-release-identity-cli.js";
import { createWorkflowReleasePinCommand } from "../copy-workflows/workflow-release-pin-cli.js";
import { createRegistryResultsCommand } from "../release-publication/registry-results-cli.js";
import { createRecoveryIdentityCommand } from "../release-identity/recovery-identity-cli.js";
import { createPackageReviewSelectionCommand } from "../prepare-release/package-review-selection-cli.js";
import { createPackageReviewBodyCommand } from "../prepare-release/package-review-body-cli.js";
import { createRepositoryPreparationPrCommand } from "../prepare-release/repository-preparation-pr-cli.js";
import { createPreparationPrOperationsCommand } from "../prepare-release/preparation-pr-operations-cli.js";
import { createRepositoryReleasePlanCommand } from "../prepare-release/repository-release-plan-cli.js";
import { createPersistentDraftCommand } from "../release-identity/persistent-draft-cli.js";
import { createPreparationSummaryCommand } from "../prepare-release/preparation-summary-cli.js";
import { createRepositoryReleaseRoutingCommand } from "../prepare-release/repository-release-routing-cli.js";
import { createWorkspaceBuildDependenciesCommand } from "../workspace/workspace-build-dependencies-cli.js";
import {
  createHasDraftPackageChangesCommand,
  createPrepareNativeDraftWriteCommand,
} from "../release-draft-sync/native-draft-write-cli.js";
import { createSelectExistingPackageDraftsCommand } from "../prepare-release/select-existing-package-drafts-cli.js";
import { createDraftReleaseVersionCommand } from "../release-identity/draft-release-version-cli.js";
import { createReleaseDrafterConfigCommand } from "../prepare-release/release-drafter-config-cli.js";
import { createReleasePackageSelectionCommand } from "../prepare-release/release-package-selection-cli.js";
import { createReleaseTargetCommand } from "../prepare-release/release-target-cli.js";
import { createCheckNpmPublicationCommand } from "../release-publication/npm-publication-check-cli.js";
import { createRecoverVsixCommand } from "../release-publication/recover-vsix-cli.js";
import { createReleaseArtifactCommand } from "../release-publication/release-artifact-cli.js";
import { createBulkPublishPlanCommand } from "../publish/bulk-publish-plan-cli.js";
import { createExtensionRegistryPolicyCommand } from "../release-publication/extension-registry-policy-cli.js";
import { createFinalizeStagedReleasesCommand } from "../release-finalize/staged-release-cli.js";
import { createRegistryPolicyCommand } from "../release-finalize/registry-policy-cli.js";
import { createFindCanonicalReleaseCommand } from "../release-finalize/canonical-release-cli.js";
import { createReleaseRecordCommand } from "../release-publication/release-record-cli.js";
import { createPublicationContentCommand } from "../release-publication/publication-content-cli.js";
import { createPublicationGuardsCommand } from "../release-publication/publication-guards-cli.js";
import { runSelection as runCheckDistAction } from "../check-dist/select.js";
import { runCopyAction } from "../copy-files-to-another-repository/copy-files.js";
import { runAction as runReleaseDraftSyncAction } from "../release-draft-sync/release-draft-sync.js";
import { runAction as runValidateReleaseIdentityAction } from "../validate-release-identity/validate-release-identity.js";
import { runVerifyWorkflowRunsAction } from "../verify-workflow-runs/verify-workflow-runs.js";
import { runWorkflowDispatchAction } from "../workflow-dispatch/workflow-dispatch.js";
import { resolveWorkspaces } from "../workspace/resolve-workspaces/index.js";
import { createValidateSchemaCommand } from "../validate-schema/validate-schema-command.js";

import { createBrowserCommand } from "../browser-extension-publish/browser-extension-publish-command.js";
import { createReleaseValidateCommand } from "../release-draft-sync/release-validate-command.js";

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
  program.addCommand(createPackageReleaseIdentityCommand());
  program.addCommand(createWorkflowReleasePinCommand());
  program.addCommand(createRegistryResultsCommand());
  program.addCommand(createRecoveryIdentityCommand());
  program.addCommand(createPackageReviewSelectionCommand());
  program.addCommand(createPackageReviewBodyCommand());
  program.addCommand(createRepositoryPreparationPrCommand());
  program.addCommand(createPreparationPrOperationsCommand());
  program.addCommand(createRepositoryReleasePlanCommand());
  program.addCommand(createPersistentDraftCommand());
  program.addCommand(createPreparationSummaryCommand());
  program.addCommand(createRepositoryReleaseRoutingCommand());
  program.addCommand(createWorkspaceBuildDependenciesCommand());
  program.addCommand(createHasDraftPackageChangesCommand());
  program.addCommand(createPrepareNativeDraftWriteCommand());
  program.addCommand(createSelectExistingPackageDraftsCommand());
  program.addCommand(createDraftReleaseVersionCommand());
  program.addCommand(createReleaseDrafterConfigCommand());
  program.addCommand(createReleasePackageSelectionCommand());
  program.addCommand(createReleaseTargetCommand());
  program.addCommand(createCheckNpmPublicationCommand());
  program.addCommand(createRecoverVsixCommand());
  program.addCommand(createReleaseArtifactCommand());
  program.addCommand(createBulkPublishPlanCommand());
  program.addCommand(createExtensionRegistryPolicyCommand());
  program.addCommand(createFinalizeStagedReleasesCommand());
  program.addCommand(createRegistryPolicyCommand());
  program.addCommand(createFindCanonicalReleaseCommand());
  program.addCommand(createPublicationGuardsCommand());
  program.addCommand(createPublicationContentCommand());
  program.addCommand(createReleaseRecordCommand());
  program.addCommand(createValidateSchemaCommand());
  program.addCommand(createReleaseValidateCommand());
  program.addCommand(createBrowserCommand());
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
