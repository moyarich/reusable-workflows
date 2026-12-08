/** Public CLI module exports and feature entry point. @module */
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
