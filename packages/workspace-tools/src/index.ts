/** Public Workspace Tools programmatic API. @module */
export {
  parseWorkspaceToolsSource,
  resolveSetupOutputs,
  resolveBinDir,
  validateBinDir,
} from "./setup-workspace-tools/setup-workspace-tools.js";
export { validateReleaseMarker } from "./release-draft-sync/identity.js";
export {
  validate as validateBrowserManifest,
  safeDir as safeBrowserDirectory,
} from "./browser-extension-publish/manifest.js";
export type { Store } from "./browser-extension-publish/manifest.js";
export {
  copyFiles,
  validateOptions as validateCopyFilesOptions,
} from "./copy-files-to-another-repository/index.js";
export type { CopyOptions } from "./copy-files-to-another-repository/index.js";
export { syncYamlValues } from "./sync-yaml-values/sync-yaml-values.js";
export type {
  YamlUpdate,
  YamlUpdateOptions,
} from "./sync-yaml-values/sync-yaml-values.js";

export { validateSchema } from "./validate-schema/validate-schema.js";

export type { SchemaValidationResult } from "./validate-schema/validate-schema.js";

export { chromePublish } from "./browser-extension-publish/chrome-publish.js";
export { firefoxPublish } from "./browser-extension-publish/firefox-publish.js";
export { packageExtension } from "./browser-extension-publish/package-extension.js";
export { runSelection as runCheckDistAction } from "./check-dist/select.js";
export { runCopyAction } from "./copy-files-to-another-repository/index.js";
export { runAction as runReleaseDraftSyncAction } from "./release-draft-sync/index.js";
export { runResolveWorkspacesAction } from "./workspace/resolve-workspaces/index.js";
export { runAction as runValidateReleaseIdentityAction } from "./validate-release-identity/index.js";
export { runVerifyWorkflowRunsAction } from "./verify-workflow-runs/index.js";
export { runWorkflowDispatchAction } from "./workflow-dispatch/workflow-dispatch.js";

export { resolveWorkspaces } from "./workspace/resolve-workspaces/index.js";
export { selectDistributionTargets } from "./check-dist/select-targets.js";
export * from "./check-jsdoc/check-jsdoc.js";
export * from "./dependency-check/dependency-check.js";
export * from "./discover-packages/discover-packages.js";
export * from "./issue-dependency-tree/issue-dependency-tree.js";
export * from "./package-lock/package-lock.js";
export * from "./prepare-release/prepare-release.js";
export * from "./publish/publish.js";
export {
  parseReleaseArgument,
  releaseNotes,
  changelogSection,
  existingChangelogSection,
  npmVersionArgs,
  buildReleasePlan,
  release,
  releaseWorkspacePackage,
} from "./release/release.js";
export * from "./sim-version-resolver/sim-version-resolver.js";
export { planApprovedRelease } from "./release-identity/workspace-approved-release.js";
export * from "./release-identity/release-identity.js";
export { copyWorkflow } from "./copy-workflows/copy-workflows.js";
export { syncCopyWorkflowChoices } from "./copy-workflows/sync-copy-workflow-choices.js";
export { syncWorkflowChoices } from "./sync/sync-workflow-choices.js";
export { syncReleaseChoices } from "./sync/sync-release-choices.js";
export { runSyncReleaseSummary } from "./sync/sync-release-summary.js";
export * from "./release-finalize/find-canonical-release.js";
export {
  finalizeRelease,
  recordPendingPublication,
  backfillRelease,
} from "./release-finalize/finalize-staged-releases.js";
export * from "./release-publication/npm-registry.js";
export * from "./release-publication/publication.js";
export * from "./release-publication/registry-policy.js";
export * from "./release-publication/extension-registry-policy.js";
export * from "./release-publication/release-artifact.js";
export { ensureReleaseRecord } from "./release-publication/release-record.js";
export * from "./release-publication/publication-content.js";
export * from "./release-publication/publication-guards.js";
export { recoverVsix, vsixUrl } from "./release-publication/recover-vsix.js";
export * from "./prepare-release/release-drafter-config.js";
export * from "./prepare-release/release-package-selection.js";
export * from "./prepare-release/release-targets.js";
export * from "./publish/bulk-publish-plan.js";
export * from "./release-identity/draft-release-version.js";
export * from "./release-draft-sync/reconcile-rules.js";
