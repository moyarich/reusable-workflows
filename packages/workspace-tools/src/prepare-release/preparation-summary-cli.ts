import { Command } from "commander";
import type {
  PreparationManifest,
  PreparationReport,
} from "./preparation-report-types.ts";
import { execFileSync } from "node:child_process";
import {
  readFileSync,
  appendFileSync,
  existsSync,
  writeFileSync,
} from "node:fs";

/** Create the preparation-summary command. */
export function createPreparationSummaryCommand(): Command {
  return new Command("preparation-summary")
    .action(() => {
      const dir = process.env.RUNNER_TEMP + "/release-preparation";
      const read = (file: string) =>
        JSON.parse(readFileSync(dir + "/" + file, "utf8"));
      const manifest: PreparationManifest = read("manifest.json");
      const report: PreparationReport | null = existsSync(dir + "/report.json")
        ? read("report.json")
        : null;
      const details = new Map((report?.packages ?? []).map((p) => [p.name, p]));
      const env = process.env;
      const state = env.CHANGESETS_STATE ? JSON.parse(env.CHANGESETS_STATE) : {};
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
      const effectiveEngine = report ? "changesets" : "native";
      const cell = (value: unknown) =>
        String(value ?? "—")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/\|/g, "&#124;")
          .replace(/\x60/g, "&#96;")
          .replace(/[\r\n]/g, " ");
      const table = (head: string[], rows: unknown[][]) =>
        [
          "| " + head.join(" | ") + " |",
          "| " + head.map(() => "---").join(" | ") + " |",
          ...rows.map((row) => "| " + row.map(cell).join(" | ") + " |"),
        ].join("\n");
      const git = (...args: string[]) =>
        execFileSync("git", args, { encoding: "utf8" });
      const tracked = git("diff", "--name-only", "-z", "HEAD", "--")
        .split("\0")
        .filter(Boolean);
      const untracked = git("ls-files", "--others", "--exclude-standard", "-z")
        .split("\0")
        .filter(Boolean);
      const files = [...new Set([...tracked, ...untracked])]
        .filter(
          (file) => file !== ".release-tools" && !file.startsWith(".release-tools/"),
        )
        .sort();
      const count = (pattern: RegExp) =>
        files.filter((file) => pattern.test(file)).length;
      const lines = [
        "## Release preparation",
        "",
        "Preparation completed in the runner checkout. Nothing has been published.",
        "",
        "### Configuration",
        "",
        table(
          ["Setting", "Value"],
          [
            ["Effective engine", effectiveEngine],
            ["Package selection", env.SELECTOR],
            ["Version mode", env.MODE],
            ["Version bump", env.BUMP],
            ["Target branch", env.TARGET_BRANCH],
            [
              "Publication state",
              report
                ? Object.hasOwn(state, "publishedVersions")
                  ? "Verified state input"
                  : "Registry discovery"
                : "Native resolver",
            ],
            ["Changelog sources", sources],
            ["Changelog output", enabled ? env.CHANGELOG_OUTPUT : "Disabled"],
            [
              "Dry run",
              env.DRY_RUN === "true" ? "Yes — no PR" : "No — review PR if needed",
            ],
          ],
        ),
        "",
        "### Prepared packages",
        "",
        manifest.packages.length
          ? table(
              ["Package", "Published", "Current manifest", "Prepared", "Selection"],
              manifest.packages.map((p) => {
                const d = details.get(p.name);
                return [
                  p.name,
                  d
                    ? d.publishedVersion === null
                      ? "Unpublished"
                      : d.publishedVersion
                    : "Not reported",
                  p.currentVersion,
                  p.version,
                  d?.reason ?? "Not reported",
                ];
              }),
            )
          : "No packages selected for release.",
        "",
        "### Pending packages",
        "",
        report
          ? report.pending.length
            ? table(
                ["Package", "Disposition"],
                report.pending.map((name) => [
                  name,
                  report.excludedPending.includes(name)
                    ? "Excluded by reviewed state"
                    : "Pending",
                ]),
              )
            : "No unresolved or excluded pending packages."
          : "Not reported by the native engine.",
        "",
      ];
      const baselines = (report?.packages ?? []).filter((p) => p.gitBaseline);
      if (baselines.length)
        lines.push(
          "### Git changelog baselines",
          "",
          table(
            ["Package", "Published tag(s)", "History range"],
            baselines.map((p) => [
              p.name,
              p.gitBaseline!.tags.join(", ") || "First release (no tag)",
              p.gitBaseline!.range,
            ]),
          ),
          "",
        );
      lines.push(
        "### Actual file changes",
        "",
        table(
          ["File type", "Changed files"],
          [
            ["Package manifests", count(/(^|\/)package\.json$/)],
            ["Lockfiles", count(/(^|\/)package-lock\.json$/)],
            ["Changelogs", count(/(^|\/)CHANGELOG\.md$/)],
            ["All files", files.length],
          ],
        ),
        "",
      );
      if (files.length)
        lines.push(
          "<details><summary>Changed paths</summary>",
          "",
          ...files.map((file) => "- " + cell(file)),
          "",
          "</details>",
          "",
        );
      else lines.push("No repository file changes.", "");
      if (existsSync(dir + "/release-notes.json")) {
        const { changelogs }: { changelogs: { name: string; markdown: string }[] } =
          read("release-notes.json");
        if (!Array.isArray(changelogs))
          throw new Error("Missing structured changelog output");
        writeFileSync(
          dir + "/release-notes.md",
          changelogs
            .map(({ name, markdown }) => "# " + name + "\n\n" + markdown.trimEnd())
            .join("\n\n") + "\n",
        );
      }
      if (existsSync(dir + "/release-notes.md")) {
        const notes = readFileSync(dir + "/release-notes.md", "utf8");
        lines.push(
          "### Proposed release notes",
          "",
          notes.trim() || "No release notes generated.",
          "",
        );
      } else if (enabled) {
        lines.push(
          "### Proposed release notes",
          "",
          "File mode: review prepared CHANGELOG.md changes in the PR or changed paths above.",
          "",
        );
      }
      lines.push(
        "### Artifacts to upload",
        "",
        "- prepared-release-manifest — original release plan",
        ...(report
          ? [
              "- prepared-release-diagnostics — publication baselines and selection details",
            ]
          : []),
        ...(env.CHANGELOG_OUTPUT !== "file"
          ? ["- prepared-release-notes — generated release notes"]
          : []),
        "",
        "Retention: 30 days.",
        "",
      );
      if (!env.GITHUB_STEP_SUMMARY) throw Error("Missing GITHUB_STEP_SUMMARY");
      appendFileSync(env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
    });
}
