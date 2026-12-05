import process$1 from "node:process";
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
// ../workspace-tools/dist/release-identity/release-marker.js
var versionedMarker = /<!--\s*release-draft-sync:(v\d+)\b([\s\S]*?)-->/g;
var legacyTarget = /<!--\s*release-draft-sync:target=([^\s>]+)\s*-->/;
var legacySeed = /<!--\s*release-draft-sync:seed-sha=([^\s>]+)(?:\s+source=([^\s>]+))?\s*-->/;
var fields = [
	"package",
	"version",
	"tag",
	"target",
	"seed-sha",
	"source"
];
function parseV2(content) {
	const data = {};
	for (const line of content.trim().split("\n")) {
		const at = line.indexOf("=");
		if (at < 1) throw new Error("Invalid release identity field: " + line);
		const key = line.slice(0, at), value = line.slice(at + 1);
		if (!fields.includes(key) || key in data || !value) throw new Error("Invalid or duplicate identity field: " + key);
		data[key] = value;
	}
	for (const key of fields.slice(0, 4)) if (!data[key]) throw new Error("Missing release identity field: " + key);
	return {
		format: "v2",
		...data
	};
}
function parseLegacy(body) {
	const target = body.match(legacyTarget)?.[1];
	const seed = body.match(legacySeed);
	return target || seed ? {
		format: "legacy",
		target,
		"seed-sha": seed?.[1],
		source: seed?.[2]
	} : null;
}
var parsers = { v2: parseV2 };
function readVersionedMarker(body) {
	const matches = [...body.matchAll(versionedMarker)];
	if (matches.length > 1) throw new Error("Multiple release identity markers found.");
	return matches.length ? [matches[0][1], matches[0][2]] : null;
}
/** Resolve the tag from a persistent draft, including earlier tag-only markers. */
function readDraftTag(body) {
	const marker = readVersionedMarker(body);
	if (marker?.[0] !== "v2") return;
	const fields = marker[1].trim().split("\n").filter((line) => line.startsWith("tag="));
	if (fields.length !== 1) throw new Error("Invalid release identity metadata");
	return fields[0].slice(4);
}
/** Parse the canonical or legacy identity marker from release notes. */
function parseReleaseMarker(body = "") {
	const marker = readVersionedMarker(body);
	if (marker) {
		const [version, content] = marker;
		const parser = parsers[version];
		if (!parser) throw new Error("Unsupported release identity marker version: " + version);
		return parser(content);
	}
	return parseLegacy(body);
}
/** Validate release identity against expected metadata. */
function validateReleaseMarker(body, expected) {
	const marker = parseReleaseMarker(body);
	if (!marker) return { format: "none" };
	if (marker.format === "v2") for (const key of [
		"package",
		"version",
		"tag",
		"target"
	]) {
		const field = key;
		if (expected[field] && marker[field] !== expected[field]) throw new Error(`Release identity mismatch for ${key}: marker=${marker[field]} expected=${expected[field]}`);
	}
	else if (expected.target && marker.target && marker.target !== expected.target && marker.target !== expected.package) throw new Error("Legacy release target mismatch: " + marker.target);
	return marker;
}
// ../workspace-tools/dist/release-publication/release-selection.js
/** Decide which record owns a release identity before any workflow writes it. */
function selectRelease(releases, tag, matchesDraft = (release, tag) => release.tag_name === tag) {
	const published = releases.find((release) => !release.draft && release.tag_name === tag);
	if (published) return {
		action: "skipped",
		release: published,
		reason: "already published"
	};
	const drafts = releases.filter((release) => release.draft && matchesDraft(release, tag));
	if (drafts.length > 1) throw Error("Ambiguous release identity: " + tag);
	if (drafts.length === 1) return {
		action: "reused",
		release: drafts[0]
	};
	return {
		action: "create",
		release: null
	};
}
Object.freeze({
	npm: ".tgz",
	vscode: ".vsix",
	browser: ".zip"
});
// ../workspace-tools/dist/release-publication/publication.js
var marker = /<!-- release-publication:v1 ([A-Za-z0-9+/=]+) -->/g;
function readPublication(body = "") {
	const matches = [...(body ?? "").matchAll(marker)];
	if (matches.length > 1) throw Error("Duplicate publication metadata");
	if (!matches.length) return null;
	return JSON.parse(Buffer.from(matches[0][1], "base64").toString("utf8"));
}
// ../workspace-tools/dist/release-finalize/find-canonical-release.js
function matchesCanonicalTag(release, tag) {
	if (!release.draft) return release.tag_name === tag;
	const body = release.body ?? "";
	const tags = [readPublication(body)?.tag, readDraftTag(body)].filter(Boolean);
	if ((release.tag_name === tag || tags.includes(tag)) && tags.some((value) => value !== tag)) throw Error("Conflicting release identity metadata: " + release.id);
	return release.tag_name === tag || tags.includes(tag);
}
function selectCanonicalRelease(releases, tag) {
	return selectRelease(releases.flat(), tag, matchesCanonicalTag);
}
function findCanonicalRelease(releases, tag) {
	return selectCanonicalRelease(releases, tag).release;
}
// ../workspace-tools/dist/validate-release-identity/release-lookup.js
function findReleaseByTag(raw, tag) {
	const pages = JSON.parse(raw);
	if (!Array.isArray(pages)) throw new Error("GitHub releases response must be an array");
	return findCanonicalRelease(pages.flat().filter((value) => value !== null && typeof value === "object" && Number.isSafeInteger(value.id) && typeof value.tag_name === "string" && typeof value.draft === "boolean" && (value.body === void 0 || value.body === null || typeof value.body === "string")), tag) ?? void 0;
}
// ../workspace-tools/dist/validate-release-identity/index.js
/** GitHub release identity validation action adapter. */
var input = (name) => {
	const key = "INPUT_" + name.toUpperCase();
	return process$1.env[key] ?? process$1.env[key.replaceAll("-", "_")] ?? "";
};
/** Run identity validation using GitHub CLI and GitHub Actions outputs. */
function runAction() {
	const tag = input("release-tag");
	if (!tag) throw new Error("release-tag is required");
	const repository = process$1.env.GITHUB_REPOSITORY;
	if (!repository || !/^[\w.-]+\/[\w.-]+$/.test(repository)) throw new Error("Invalid GitHub repository");
	const release = findReleaseByTag(execFileSync("gh", [
		"api",
		"--paginate",
		"--slurp",
		"repos/" + repository + "/releases?per_page=100"
	], { encoding: "utf8" }), tag);
	if (!release) {
		if (input("required") === "true") throw new Error("No GitHub Release for tag: " + tag);
		console.log("No release exists for tag " + tag + "; skipping marker validation.");
		return;
	}
	const marker = validateReleaseMarker(release.body || "", {
		tag,
		package: input("package-name"),
		version: input("version"),
		target: input("target")
	});
	console.log("Release " + tag + " metadata format: " + marker.format);
	if (process$1.env.GITHUB_OUTPUT) appendFileSync(process$1.env.GITHUB_OUTPUT, "format=" + marker.format + "\n");
}
// src/validate-release-identity/action-entry.ts
/** Executable entrypoint for release identity validation action. */
try {
	runAction();
} catch (error) {
	console.error("::error::" + (error instanceof Error ? error.message : String(error)));
	process.exitCode = 1;
}
export {};
