import type { RecoveryReleaseBackup } from "./recovery-release-backup.js";

export interface RecoveryReportRegistry {
  npm: string;
  github: string;
}

export interface RestoreRecoveryReport {
  package: { name: string; version: string; registry: string };
  identity: { tag: string };
  source: { kind: string; resolvedKind: string; value: string; commit: string };
  backup: RecoveryReleaseBackup;
  registry: RecoveryReportRegistry;
  matchedTag: string;
  status: "matched" | "not-required";
  matchedRegistry: string;
  attempts: unknown[];
}

/** Escape untrusted values before inserting them into Markdown table cells. */
function cell(value: string): string {
  return value
    .replace(/[\r\n]/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\|/g, "&#124;")
    .replace(/`/g, "&#96;");
}

function jsonBlock(value: unknown): string {
  const json = JSON.stringify(value, null, 2);
  return "~~~json\n" + json + "\n~~~\n";
}

/** Render the registry state shared by reset and restore summaries. */
export function renderRecoveryRegistryReport(
  registry: RecoveryReportRegistry,
  reset: boolean,
): string {
  return [
    reset ? "# Registry publication state" : "## Registry publication state",
    "",
    reset ? "| Registry | State | Reset action |" : "| Registry | State |",
    reset ? "| --- | --- | --- |" : "| --- | --- |",
    ...(
      [
        ["npmjs.org", registry.npm],
        ["GitHub Packages", registry.github],
      ] as const
    ).map(
      ([name, state]) =>
        "| " +
        name +
        " | **" +
        cell(state) +
        "** |" +
        (reset
          ? " " + (state === "published" ? "block" : "eligible") + " |"
          : ""),
    ),
    "",
    "",
  ].join("\n");
}

/** Explain why reset was blocked during a preview. */
export function renderResetBlockedReport(): string {
  return (
    "## Reset preview blocked\n\n" +
    "This package version is already published. Reset is prohibited.\n" +
    "No release, Git tag, or registry state was changed.\n" +
    "Restore can repair a published version only from its original source.\n"
  );
}

/** Render the failed artifact-equivalence audit. */
export function renderRestoreMismatchReport(attempts: unknown[]): string {
  return (
    "\n## Artifact equivalence\n\n" +
    "The candidate commit does not reproduce any published registry copy.\n\n" +
    jsonBlock(attempts)
  );
}

/** Render a resolved restore report without performing release mutations. */
export function renderRestoreRecoveryReport(
  report: RestoreRecoveryReport,
): string {
  const { package: pkg, identity, source, backup, registry } = report;
  const rows = [
    ["Package", pkg.name],
    ["Version", pkg.version],
    ["Canonical release tag", identity.tag],
    ["Matched existing tag", report.matchedTag || "none"],
    ["Source kind", source.kind],
    ["Resolved source kind", source.resolvedKind],
    ["Source value", source.value],
    ["Resolved restore commit", source.commit],
    ["Existing release backup", backup.releaseId || "none"],
    [
      "Finalized release (audit only)",
      String(backup.disposition === "audit-only"),
    ],
    ["Existing draft seed SHA", backup.seedSha || "none"],
    ["Suggested manual seed SHA", source.commit],
    ["Configured package registry", pkg.registry],
  ];
  return (
    [
      "# Restore release",
      "",
      "| Setting | Value |",
      "| --- | --- |",
      ...rows.map(
        ([label, value]) => "| " + label + " | `" + cell(value) + "` |",
      ),
      "",
      renderRecoveryRegistryReport(registry, false).trimEnd(),
      "",
      "## Artifact equivalence",
      "",
      "Status: **" + cell(report.status) + "**",
      "",
      report.status === "matched"
        ? "Matched published copy: `" + cell(report.matchedRegistry) + "`"
        : "No supported registry contains this exact version, so published-artifact equivalence is not required.",
      "",
      ...(report.attempts.length ? [jsonBlock(report.attempts)] : []),
    ].join("\n") + "\n"
  );
}
