import { readFileSync, statSync } from "node:fs";
import { n as verifyReleaseBranch, r as verifyReviewedDraft, t as validateReleaseInputs } from "./_chunks/publication-guards-DWDlgiap.mjs";
// ../workspace-tools/dist/release-publication/publication-guards-cli.js
var [command, expected, actual] = process.argv.slice(2);
if (command === "inputs") {
	const file = process.env.CHANGELOG_FILE || "";
	validateReleaseInputs(process.env, statSync(file, { throwIfNoEntry: false })?.isFile() ?? false);
} else if (command === "branch") verifyReleaseBranch(expected, actual);
else if (command === "draft") {
	const input = readFileSync(0, "utf8").trim();
	verifyReviewedDraft(input ? JSON.parse(input) : null, process.env.EXISTING_DRAFT_ID || "", process.env.EXPECTED_DRAFT_BODY || "");
} else throw Error("Unsupported publication guard command");
export {};
