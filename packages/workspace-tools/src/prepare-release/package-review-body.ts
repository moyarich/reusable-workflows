import type {
  PreparedPackage,
  PreparationReport,
} from "./preparation-report-types.js";
import type { PublishedVersions } from "./publication-state.js";
import {
  describePreparationChangelog,
  formatPreparationMarkdownTable,
} from "./preparation-report-markdown.js";

export interface PackageReviewBodyInput {
  packages: PreparedPackage[];
  report: PreparationReport | null;
  published: PublishedVersions;
  env: Readonly<Record<string, string | undefined>>;
  state: object;
}

/** Render review Markdown without accessing the filesystem or process environment. */
export function renderPackageReviewBody({
  packages,
  report,
  published,
  env,
  state,
}: PackageReviewBodyInput): string {
  const details = new Map((report?.packages ?? []).map((p) => [p.name, p]));
  const { enabled, sources } = describePreparationChangelog(env, state);
  const selection = {
    schemaVersion: 1,
    packages: packages.map(({ name, directory }) => ({ name, directory })),
  };
  const runUrl =
    env.GITHUB_SERVER_URL +
    "/" +
    env.GITHUB_REPOSITORY +
    "/actions/runs/" +
    env.GITHUB_RUN_ID;
  const body = [
    "## Release preparation",
    "",
    "Review the proposed versions, dependency ranges, lockfile and release notes before merging. This PR does not publish packages or create releases.",
    "",
    "### Configuration",
    "",
    formatPreparationMarkdownTable(
      ["Setting", "Value"],
      [
        ["Target branch", env.BASE],
        ["Effective engine", report ? "changesets" : "native"],
        ["Version mode", env.MODE],
        ["Version bump", env.BUMP],
        ["Changelog sources", sources],
        ["Changelog output", enabled ? env.CHANGELOG_OUTPUT : "Disabled"],
      ],
    ),
    "",
    "### Prepared packages",
    "",
    packages.length
      ? formatPreparationMarkdownTable(
          ["Package", "Published", "Current", "Prepared", "Selection"],
          packages.map((p) => {
            const d = details.get(p.name);
            return [
              p.name,
              d
                ? d.publishedVersion === null
                  ? "Unpublished"
                  : d.publishedVersion
                : (published[p.name] ?? "Not reported"),
              p.currentVersion,
              p.version,
              d?.reason ?? "Declared unpublished version",
            ];
          }),
        )
      : "No packages selected.",
    "",
    ...(report?.pending.length
      ? [
          "### Pending packages",
          "",
          formatPreparationMarkdownTable(
            ["Package", "Disposition"],
            report.pending.map((name) => [
              name,
              report.excludedPending.includes(name)
                ? "Excluded by reviewed state"
                : "Pending",
            ]),
          ),
          "",
        ]
      : []),
    "### Changelog review",
    "",
    !enabled
      ? "Changelog generation was not requested."
      : env.CHANGELOG_OUTPUT === "file"
        ? "Review the prepared CHANGELOG.md files in the Files changed tab."
        : "Review the proposed release notes in the [workflow summary and prepared-release-notes artifact](" +
          runUrl +
          "). Physical changelog files were not updated by the generator.",
    "",
    "### Review",
    "",
    "- [Preparation workflow run and artifacts](" +
      runUrl +
      ") (artifacts retained for 30 days).",
    "- The branch remains editable. Final package versions are read from merged package.json files; this description and the proposed artifacts may become stale after edits.",
    "- If present, .github/release-review.md is an informational marker and may be removed after other changes are made.",
    "",
    "### Approved package selection",
    "",
    "This selection can be edited during review. Preserve the markers for automated merge verification.",
    "",
    "<!-- release-preparation:start -->",
    "\x60\x60\x60json",
    JSON.stringify(selection, null, 2),
    "\x60\x60\x60",
    "<!-- release-preparation:end -->",
    "",
    "Merge only after CI passes.",
  ].join("\n");

  return body + "\n";
}
