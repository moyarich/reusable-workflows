import type {
  RecoveryAuditOperation,
  RecoveryBeforeSnapshot,
  RecoveryAfterSnapshot,
} from "./recovery-audit.js";

/** Escape dynamic audit values in Markdown table cells. */
export function escapeRecoveryAuditCell(value: unknown): string {
  return String(value ?? "")
    .replace(/[\r\n]/g, " ")
    .replace(
      /[&<>|`*_\[\]\\]/g,
      (character) => "&#" + character.charCodeAt(0) + ";",
    );
}

/** Render the original API snapshot without including release bodies or assets. */
export function renderRecoveryBeforeAudit(
  snapshot: RecoveryBeforeSnapshot,
): string {
  return (
    "## Before recovery (GitHub API)\n\n~~~json\n" +
    JSON.stringify(snapshot, null, 2) +
    "\n~~~\n"
  );
}

/** Render the independently observed after-state, without claiming a successful mutation. */
export function renderRecoveryAfterAudit(
  snapshot: RecoveryAfterSnapshot,
  operation: RecoveryAuditOperation,
  dryRun: boolean,
  resolveResult: string,
): string {
  const heading =
    operation === "reset"
      ? "# Release reset · Verified state"
      : "## After recovery";
  if (!snapshot.tag)
    return (
      heading +
      "\n\nRecovery target was not resolved; no after-state can be verified.\n"
    );
  const rows: [string, unknown][] = [
    ["Canonical tag", snapshot.tag],
    ["Tag lookup", snapshot.tag_state],
  ];
  if (snapshot.tag_state === "present")
    rows.push(["Tag object SHA", snapshot.tag_sha]);
  if (snapshot.release) {
    rows.push(
      ["Release ID", snapshot.release.id],
      ["Release state", snapshot.release.draft ? "draft" : "published"],
      ["Immutable", snapshot.release.immutable ?? false],
      ["Title", snapshot.release.name ?? ""],
    );
  } else rows.push(["Release lookup", snapshot.release_state]);
  const note = dryRun
    ? "Dry-run: this is an unchanged-state audit, not proof of a recovery mutation."
    : resolveResult !== "success"
      ? "Recovery failed during resolution; after-state recorded for diagnosis."
      : "After-state independently queried from GitHub. Original state is retained in the before-state audit artifact.";
  return [
    heading,
    "",
    "| Field | Value |",
    "| --- | --- |",
    ...rows.map(
      ([key, value]) =>
        "| " + key + " | " + escapeRecoveryAuditCell(value) + " |",
    ),
    "",
    note,
    "",
  ].join("\n");
}
