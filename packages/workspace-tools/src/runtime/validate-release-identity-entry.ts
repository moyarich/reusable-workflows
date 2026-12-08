/** Executable entrypoint for release identity validation action. */
import { runValidateReleaseIdentityAction } from "../index.js";

try {
  runValidateReleaseIdentityAction();
} catch (error) {
  console.error(
    "::error::" + (error instanceof Error ? error.message : String(error)),
  );
  process.exitCode = 1;
}
