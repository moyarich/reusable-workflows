import { formatReleaseCommits } from "./commit-rules.js";
import {
  draftChangelogSection,
  hasMeaningfulGeneratedBody,
} from "./release-note-rules.js";
import { reconcileReleaseBody } from "./release-body-rules.js";
/** Commander-powered CLI command and feature implementation. @module */
import {
  existsSync,
  readFileSync,
  writeFileSync,
  appendFileSync,
} from "node:fs";
import process from "node:process";
import { execFileSync } from "node:child_process";
function commitFallback(targetPath: string): string {
  const args = ["log", "--reverse", "--format=%s%x09%h", "HEAD"];
  if (targetPath && targetPath !== ".") {
    args.push("--", targetPath);
  }
  const output = execFileSync("git", args, { encoding: "utf8" }).trim();
  return formatReleaseCommits(output);
}
function input(name: string, required = false): string {
  const suffix = name.toUpperCase();
  const value =
    process.env[`INPUT_${suffix}`] ??
    process.env[`INPUT_${suffix.replaceAll("-", "_")}`] ??
    "";
  if (required && !value) {
    throw new Error(`Missing required input: ${name}`);
  }
  return value;
}
function setOutput(name: string, value: string): void {
  const outputFile = process.env.GITHUB_OUTPUT;
  if (outputFile) {
    appendFileSync(
      outputFile,
      `${name}=${value}
`,
    );
  }
}
function runReleaseDraftSyncAction(): void {
  const existingBodyFile = input("existing-body-file", true);
  const generatedBodyFile = input("generated-body-file", true);
  const outputFile = input("output-file", true);
  const changelogPath = input("changelog-path") || "CHANGELOG.md";
  const version = input("version");
  const targetKey = input("target-key") || "root";
  const seedSha = input("seed-sha");
  const targetPath = input("target-path");
  const existingBody = existsSync(existingBodyFile)
    ? readFileSync(existingBodyFile, "utf8")
    : "";
  const generatedBody = existsSync(generatedBodyFile)
    ? readFileSync(generatedBodyFile, "utf8")
    : "";
  const curatedNotes =
    version && existsSync(changelogPath)
      ? draftChangelogSection(readFileSync(changelogPath, "utf8"), version)
      : "";
  const commitNotes =
    !curatedNotes &&
    !existingBody.trim() &&
    !hasMeaningfulGeneratedBody(generatedBody.trim())
      ? commitFallback(targetPath)
      : "";
  const result = reconcileReleaseBody({
    existingBody,
    generatedBody,
    curatedNotes,
    commitNotes,
    targetKey,
    seedSha,
  });
  writeFileSync(
    outputFile,
    `${result.trim()}
`,
  );
  setOutput("body-file", outputFile);
  setOutput("seed-sha", seedSha);
}
export { runReleaseDraftSyncAction };
