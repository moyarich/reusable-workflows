/** Executable entrypoint for release identity validation action. */
import { runAction } from "@moyarich/workspace-tools/validate-release-identity/index";

try {
  runAction();
} catch (error) {
  console.error(
    "::error::" + (error instanceof Error ? error.message : String(error)),
  );
  process.exitCode = 1;
}
