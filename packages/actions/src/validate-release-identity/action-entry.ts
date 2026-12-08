/** Executable entrypoint for release identity validation action. */
import { runValidateReleaseIdentityAction } from "@moyarich/workspace-tools";

try {
  runValidateReleaseIdentityAction();
} catch (error) {
  console.error(
    "::error::" + (error instanceof Error ? error.message : String(error)),
  );
  process.exitCode = 1;
}
