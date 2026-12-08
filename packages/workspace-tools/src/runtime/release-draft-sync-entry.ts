/** Executable entrypoint for the release draft sync action. */
import { runReleaseDraftSyncAction } from "../index.js";

try {
  runReleaseDraftSyncAction();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`release-draft-sync: ${message}\n`);
  process.exitCode = 1;
}
