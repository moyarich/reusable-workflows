import { createWorkspaceApprovedReleaseCommand } from "./workspace-approved-release-cli.js";

try {
  await createWorkspaceApprovedReleaseCommand().parseAsync();
} catch (error) {
  process.stderr.write(String(error) + "\n");
  process.exitCode = 1;
}
