import type {
  runWorkspacePrepareRelease,
  WorkspacePrepareReleaseOptions,
} from "./workspace-prepare-release-operation.js";

/** Format preparation output without performing I/O. */
export function formatWorkspacePrepareReleaseResult(
  result: Awaited<ReturnType<typeof runWorkspacePrepareRelease>>,
  mode: WorkspacePrepareReleaseOptions["changelogOutput"],
): string {
  if (mode === "stdout") {
    return (
      result.changelogs
        .map(({ name, markdown }) => "# " + name + "\n\n" + markdown.trimEnd())
        .join("\n\n") + (result.changelogs.length ? "\n" : "")
    );
  }
  return (
    JSON.stringify(
      mode === "json"
        ? { ...result.manifest, changelogs: result.changelogs }
        : result.manifest,
      null,
      2,
    ) + "\n"
  );
}
