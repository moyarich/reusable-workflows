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
export { validateReleaseMarker as n, readDraftTag as t };
