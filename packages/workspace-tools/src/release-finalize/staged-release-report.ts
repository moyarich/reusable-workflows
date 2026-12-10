import { escapeMarkdownCell } from "../markdown/render.js";

export interface StagedReleaseReportEntry {
  id: number;
  label: string;
  status: string;
  url?: string;
  registryRows: readonly (readonly [string, string])[];
}

/** Render release and registry outcomes without exposing dynamic Markdown syntax. */
export function renderStagedReleaseEntry(
  entry: StagedReleaseReportEntry,
): string {
  const label = escapeMarkdownCell(entry.label);
  let url: URL | undefined;
  try {
    const candidate = new URL(entry.url ?? "");
    if (
      candidate.protocol === "https:" &&
      !candidate.username &&
      !candidate.password
    )
      url = candidate;
  } catch {
    // Invalid URLs are rendered as plain release labels.
  }
  const title = url
    ? "[" +
      label +
      "](<" +
      url.href.replaceAll("<", "%3C").replaceAll(">", "%3E") +
      ">)"
    : label + " (#" + entry.id + ")";
  return [
    "- " + title + ": " + escapeMarkdownCell(entry.status),
    ...entry.registryRows.map(
      ([alias, status]) =>
        "  - " + escapeMarkdownCell(alias) + ": " + escapeMarkdownCell(status),
    ),
  ].join("\n");
}

/** Render metadata recovery outcomes as a single summary. */
export function renderStagedBackfillReport(
  entries: readonly StagedReleaseReportEntry[],
): string {
  return [
    "## Staged release metadata recovery",
    "",
    ...(entries.length
      ? entries.map(renderStagedReleaseEntry)
      : ["No drafts found."]),
    "",
  ].join("\n");
}
