export const escapePreparationMarkdownCell = (value: unknown) =>
  String(value ?? "—")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\|/g, "&#124;")
    .replace(/\x60/g, "&#96;")
    .replace(/[\r\n]/g, " ");
export const formatPreparationMarkdownTable = (
  head: string[],
  rows: unknown[][],
) =>
  [
    "| " + head.join(" | ") + " |",
    "| " + head.map(() => "---").join(" | ") + " |",
    ...rows.map(
      (row) => "| " + row.map(escapePreparationMarkdownCell).join(" | ") + " |",
    ),
  ].join("\n");

/** Resolve the reporting description from explicit configuration. */
export function describePreparationChangelog(
  env: Readonly<Record<string, string | undefined>>,
  state: object,
) {
  const enabled =
    env.CHANGELOG === "true" ||
    env.CHANGELOG_FROM_GIT === "true" ||
    env.CHANGELOG_OUTPUT !== "file" ||
    Object.hasOwn(state, "changelogs");
  const sources = !enabled
    ? "Disabled"
    : env.CHANGELOG_FROM_GIT === "true"
      ? "Unreleased, reviewed, dependency and Git notes"
      : "Curated, draft, scoped history fallback and dependency notes";
  return { enabled, sources };
}
