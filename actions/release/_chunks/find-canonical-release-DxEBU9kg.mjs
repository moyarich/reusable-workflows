import { t as readPublication } from "./publication-XpXop5n6.mjs";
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
/**
* Read the canonical tag from a version-two draft marker, including earlier tag-only markers.
* @param body - GitHub release notes containing optional metadata.
* @returns Tag string, or undefined when no version-two marker is present.
* @throws Error when markers are duplicated or the tag field is missing or duplicated.
*/
function readDraftTag(body) {
	const marker = readVersionedMarker(body);
	if (marker?.[0] !== "v2") return;
	const fields = marker[1].trim().split("\n").filter((line) => line.startsWith("tag="));
	if (fields.length !== 1) throw new Error("Invalid release identity metadata");
	return fields[0].slice(4);
}
/**
* Parse persistent release identity metadata, including legacy markers.
* @param body - GitHub release notes; defaults to an empty string.
* @returns Parsed marker, or null when none exists.
* @throws Error for duplicate markers, unsupported versions, or malformed fields.
*/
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
/**
* Check release metadata against the expected canonical identity.
* @param body - Existing release notes.
* @param expected - Known package, version, tag, and target fields to compare.
* @returns Parsed marker, or a format-none result when metadata is absent.
* @throws Error for mismatched identity or malformed metadata.
*/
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
/**
* Select the release record that owns a tag before writing release metadata.
* @typeParam T - Release record type, including caller-specific fields.
* @param releases - Candidate release records.
* @param tag - Expected exact tag.
* @param matchesDraft - Optional draft identity matcher, defaulting to exact tag equality.
* @returns Published, reusable draft, or creation decision.
* @throws Error when multiple drafts match and no published release owns the tag.
*/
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
// ../workspace-tools/dist/release-finalize/find-canonical-release.js
/**
* Match the exact tag or a draft's canonical identity metadata.
* Published releases are matched only by their actual tag.
*
* @param release - Release record to inspect.
* @param tag - Expected canonical release tag.
* @returns Whether the record claims the requested tag.
* @throws Error for conflicting identity metadata.
*/
function matchesCanonicalTag(release, tag) {
	if (!release.draft) return release.tag_name === tag;
	const body = release.body ?? "";
	const tags = [readPublication(body)?.tag, readDraftTag(body)].filter(Boolean);
	if ((release.tag_name === tag || tags.includes(tag)) && tags.some((value) => value !== tag)) throw Error("Conflicting release identity metadata: " + release.id);
	return release.tag_name === tag || tags.includes(tag);
}
/**
* Select the canonical release from records or paginated GitHub responses.
*
* @typeParam T - Release record type, including any additional caller fields.
* @param releases - Release records or arrays of release records.
* @param tag - Expected canonical tag.
* @returns Selection details, including the matching release or no match.
* @throws Error when identity metadata conflicts or selection is ambiguous.
*/
function selectCanonicalRelease(releases, tag) {
	return selectRelease(releases.flat(), tag, matchesCanonicalTag);
}
/**
* Find the canonical release for a tag, preferring an existing published release.
*
* @typeParam T - Release record type.
* @param releases - Flat or paginated GitHub release records.
* @param tag - Expected canonical tag.
* @returns The original matching record, or null if no release matches.
* @throws Error when identity metadata conflicts or selection is ambiguous.
* @example
* findCanonicalRelease([{ id: 1, tag_name: "v1.0.0", draft: false }], "v1.0.0");
*/
function findCanonicalRelease(releases, tag) {
	return selectCanonicalRelease(releases, tag).release;
}
export { selectCanonicalRelease as n, validateReleaseMarker as r, findCanonicalRelease as t };
