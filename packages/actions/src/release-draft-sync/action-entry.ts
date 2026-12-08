/** Executable entrypoint for the release draft sync action. */
import { runReleaseDraftSyncAction } from "@moyarich/workspace-tools";

try {
  runReleaseDraftSyncAction();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`release-draft-sync: ${message}\n`);
  process.exitCode = 1;
}
