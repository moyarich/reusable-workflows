import "../_chunks/dist-CoSRBplQ.mjs";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import process$1 from "node:process";
import { execFileSync } from "node:child_process";
// ../workspace-tools/dist/release-draft-sync/commit-rules.js
/** Format a git log into stable, deduplicated release-note bullets. */
function formatReleaseCommits(output) {
	if (!output) return "";
	const excludedTypes = /* @__PURE__ */ new Set([
		"docs",
		"build",
		"ci",
		"test",
		"style",
		"chore",
		"refactor"
	]);
	const seen = /* @__PURE__ */ new Set();
	const entries = [];
	for (const row of output.split("\n")) {
		const [rawSubject, hash = ""] = row.split("	", 2);
		const subject = rawSubject?.trim();
		if (!subject || /^release(?:\([^)]*\))?:/i.test(subject)) continue;
		const match = subject.match(/^(feat|fix|perf|refactor|docs|build|ci|test|style|chore)(?:\([^)]*\))?!?:\s*(.+)$/i);
		const type = match?.[1]?.toLowerCase() ?? "";
		const summary = (match?.[2] ?? subject).replace(/\s*\(#\d+\)$/, "").trim();
		if (!summary || excludedTypes.has(type)) continue;
		const key = summary.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		entries.push(hash ? `- ${summary} (${hash})` : `- ${summary}`);
	}
	return entries.join("\n");
}
// ../workspace-tools/dist/release-draft-sync/release-note-rules.js
/** Pure release-note extraction and content classification. */
function changelogSection(markdown, version) {
	if (!version) return "";
	const sections = /* @__PURE__ */ new Map();
	let current = "";
	for (const line of markdown.split("\n")) {
		if (/^##\s+/.test(line)) {
			current = line.trim().match(/^##\s+\[?([^\]\s]+)\]?(?:\s+-\s+.+)?\s*$/)?.[1]?.toLowerCase() ?? "";
			if (current && !sections.has(current)) sections.set(current, []);
			continue;
		}
		if (current && !/^\[(?:unreleased|v?\d+\.\d+\.\d+[^\]]*)\]:\s/i.test(line.trim())) sections.get(current)?.push(line);
	}
	const exact = sections.get(version.toLowerCase());
	if (exact) return exact.join("\n").trim();
	const requested = version.match(/^(\d+)\.(\d+)\.(\d+)$/);
	if (!requested) return "";
	const newerThan = (previous) => {
		const match = previous.match(/^(\d+)\.(\d+)\.(\d+)$/);
		if (!match) return false;
		for (let i = 1; i <= 3; i++) {
			const difference = Number(requested[i]) - Number(match[i]);
			if (difference) return difference > 0;
		}
		return false;
	};
	if (![...sections.keys()].filter((key) => key !== "unreleased").every(newerThan)) return "";
	return sections.get("unreleased")?.join("\n").trim() ?? "";
}
function hasMeaningfulGeneratedBody(body) {
	return body.replace(/^---\r?\n> \[!WARNING\]\r?\n> Release Drafter could not find a previous \*\*published release\*\* for \x60[^\r\n]+\x60\. This draft was created \*\*without a comparison baseline\*\*\.\r?\n\r?\n> \[!IMPORTANT\]\r?\n> Treat this draft as a manual starting point\.\r?\n> Review the proposed version, tag, and notes before publishing\.\r?\n\r?\nIf you did not expect this to happen, \[open an issue\]\(https:\/\/github\.com\/release-drafter\/release-drafter\/issues\/new\?template=previous-published-release-not-found\.yml\)\.\r?\n(?:[ \t]*\r?\n)*---[ \t]*$/gm, "").replace(/^<!-- release-draft-sync:candidate package=[^\r\n]+ -->[ \t]*$/gm, "").replace(/^## Install[ \t]*\r?\n(?:[ \t]*\r?\n)*\x60{3}sh\r?\nnpm install [^\r\n]+\r?\n\x60{3}[ \t]*$/gm, "").replace(/^[ \t]*[*-]\s*No changes\.?[ \t]*$/gim, "").replace(/^[ \t]*#+[ \t]+(?:Changes|Release notes|What's Changed)[ \t]*$/gim, "").trim().length > 0;
}
// ../workspace-tools/dist/release-draft-sync/reconcile-rules.js
/** Deterministic release draft entry merging and metadata rules. */
var GENERATED_START = "<!-- release-draft-sync:generated:start -->";
var GENERATED_END = "<!-- release-draft-sync:generated:end -->";
function splitGeneratedRegion(body) {
	const start = body.indexOf(GENERATED_START);
	const end = body.indexOf(GENERATED_END);
	if (start < 0 || end < 0 || end < start) return null;
	return {
		before: body.slice(0, start).trimEnd(),
		generated: body.slice(start + 43, end).trim(),
		after: body.slice(end + 41).trimStart()
	};
}
function pullRequestMarkers(body) {
	const markers = /* @__PURE__ */ new Set();
	for (const match of body.matchAll(/<!--\s*release-draft-sync:pr=(\d+)\s*-->/g)) markers.add(match[1]);
	return markers;
}
function generatedEntries(body) {
	const groups = /* @__PURE__ */ new Map();
	let category = "Changes";
	for (const line of body.trim().split("\n")) {
		const heading = line.match(/^###\s+(.+?)\s*$/);
		if (heading) {
			category = heading[1];
			continue;
		}
		if (/^\s*[-*]\s+.+<!--\s*release-draft-sync:pr=\d+\s*-->\s*$/.test(line)) {
			const entries = groups.get(category) ?? [];
			entries.push(line.trim());
			groups.set(category, entries);
		}
	}
	return groups;
}
function appendCategoryEntries(markdown, category, entries) {
	if (!entries.length) return markdown;
	const source = markdown.trim();
	const heading = `### ${category}`;
	if (!source) return `${heading}

${entries.join("\n")}`;
	const lines = source.split("\n");
	const headingIndex = lines.findIndex((line) => line.trim() === heading);
	if (headingIndex < 0) return `${source}

${heading}

${entries.join("\n")}`;
	let insertAt = lines.length;
	for (let index = headingIndex + 1; index < lines.length; index += 1) if (/^###\s+/.test(lines[index])) {
		insertAt = index;
		break;
	}
	const prefix = lines.slice(0, insertAt);
	while (prefix.length && prefix.at(-1) === "") prefix.pop();
	return [
		...prefix,
		...entries,
		"",
		...lines.slice(insertAt)
	].join("\n").trim();
}
function mergeGeneratedEntries(existingGenerated, latestGenerated) {
	let merged = existingGenerated.trim();
	const seen = pullRequestMarkers(merged);
	for (const [category, entries] of generatedEntries(latestGenerated)) {
		const missing = entries.filter((entry) => {
			const match = entry.match(/release-draft-sync:pr=(\d+)/);
			return match && !seen.has(match[1]);
		});
		for (const entry of missing) {
			const match = entry.match(/release-draft-sync:pr=(\d+)/);
			if (match) seen.add(match[1]);
		}
		merged = appendCategoryEntries(merged, category, missing);
	}
	return merged;
}
function generatedRegion(body) {
	return [
		GENERATED_START,
		body.trim(),
		GENERATED_END
	].filter(Boolean).join("\n\n");
}
function ensureMetadata(body, targetKey, seedSha, source) {
	let result = body.trim();
	if (!/<!--\s*release-draft-sync:target=/.test(result)) result = `<!-- release-draft-sync:target=${targetKey} -->
${result}`;
	if (seedSha && !/<!--\s*release-draft-sync:seed-sha=/.test(result)) result = result.replace(/^(<!--\s*release-draft-sync:target=.*?-->)/, `$1
<!-- release-draft-sync:seed-sha=${seedSha} source=${source} -->`);
	return result.trim().replace(/(<!-- release-draft-sync:(?:target|seed-sha)=[^\n]* -->)\n(<!-- release-draft-sync:generated:start -->)/g, "$1\n\n$2");
}
// ../workspace-tools/dist/release-draft-sync/release-body-rules.js
/** Release body decisions with all external data supplied by the caller. */
function resolveInitialSeed(options) {
	if (options.curatedNotes) return {
		source: "changelog",
		body: options.curatedNotes
	};
	const generated = options.generatedBody.trim();
	if (hasMeaningfulGeneratedBody(generated)) return {
		source: "release-drafter",
		body: generatedRegion(generated)
	};
	const commits = options.commitNotes;
	if (commits) return {
		source: "commits",
		body: `## Release notes

${commits}`
	};
	return {
		source: "missing",
		body: ""
	};
}
function reconcileReleaseBody(options) {
	const existing = options.existingBody.trim();
	const generated = options.generatedBody.trim();
	if (!existing) {
		const seed = resolveInitialSeed(options);
		if (seed.source === "missing") process.stderr.write(`Missing release notes: ${options.targetKey}\n`);
		return ensureMetadata(seed.body, options.targetKey, options.seedSha, seed.source);
	}
	let body = existing;
	const split = splitGeneratedRegion(body);
	if (hasMeaningfulGeneratedBody(generated)) {
		if (split) {
			const mergedGenerated = mergeGeneratedEntries(split.generated, generated);
			body = [
				split.before,
				generatedRegion(mergedGenerated),
				split.after
			].filter(Boolean).join("\n\n");
		} else {
			const existingMarkers = pullRequestMarkers(body);
			let managed = "";
			for (const [category, entries] of generatedEntries(generated)) {
				const missing = entries.filter((entry) => {
					const match = entry.match(/release-draft-sync:pr=(\d+)/);
					return match && !existingMarkers.has(match[1]);
				});
				managed = appendCategoryEntries(managed, category, missing);
			}
			if (managed) body = `${body.trim()}

${generatedRegion(managed)}`;
		}
	}
	return ensureMetadata(body, options.targetKey, options.seedSha, "existing");
}
// ../workspace-tools/dist/release-draft-sync/index.js
/** Commander-powered CLI command and feature implementation. @module */
function commitFallback(targetPath) {
	const args = [
		"log",
		"--reverse",
		"--format=%s%x09%h",
		"HEAD"
	];
	if (targetPath && targetPath !== ".") args.push("--", targetPath);
	return formatReleaseCommits(execFileSync("git", args, { encoding: "utf8" }).trim());
}
function input(name, required = false) {
	const suffix = name.toUpperCase();
	const value = process$1.env[`INPUT_${suffix}`] ?? process$1.env[`INPUT_${suffix.replaceAll("-", "_")}`] ?? "";
	if (required && !value) throw new Error(`Missing required input: ${name}`);
	return value;
}
function setOutput(name, value) {
	const outputFile = process$1.env.GITHUB_OUTPUT;
	if (outputFile) appendFileSync(outputFile, `${name}=${value}
`);
}
function runAction() {
	const existingBodyFile = input("existing-body-file", true);
	const generatedBodyFile = input("generated-body-file", true);
	const outputFile = input("output-file", true);
	const changelogPath = input("changelog-path") || "CHANGELOG.md";
	const version = input("version");
	const targetKey = input("target-key") || "root";
	const seedSha = input("seed-sha");
	const targetPath = input("target-path");
	const existingBody = existsSync(existingBodyFile) ? readFileSync(existingBodyFile, "utf8") : "";
	const generatedBody = existsSync(generatedBodyFile) ? readFileSync(generatedBodyFile, "utf8") : "";
	const curatedNotes = version && existsSync(changelogPath) ? changelogSection(readFileSync(changelogPath, "utf8"), version) : "";
	const result = reconcileReleaseBody({
		existingBody,
		generatedBody,
		curatedNotes,
		commitNotes: !curatedNotes && !existingBody.trim() && !hasMeaningfulGeneratedBody(generatedBody.trim()) ? commitFallback(targetPath) : "",
		targetKey,
		seedSha
	});
	writeFileSync(outputFile, `${result.trim()}
`);
	setOutput("body-file", outputFile);
	setOutput("seed-sha", seedSha);
}
// src/release-draft-sync/action-entry.ts
/** Executable entrypoint for the release draft sync action. */
try {
	runAction();
} catch (error) {
	const message = error instanceof Error ? error.message : String(error);
	process.stderr.write(`release-draft-sync: ${message}\n`);
	process.exitCode = 1;
}
export {};
