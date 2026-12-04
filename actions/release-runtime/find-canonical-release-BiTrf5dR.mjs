import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { t as readPublication } from "./publication-DAB6Yo6R.mjs";
// ../cli/src/release-draft-sync/identity.ts
var versionedMarker = /<!--\s*release-draft-sync:(v\d+)\b([\s\S]*?)-->/g;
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
// ../cli/src/release-finalize/find-canonical-release.ts
function matchesCanonicalTag(release, tag) {
	if (release.tag_name === tag) return true;
	if (!release.draft) return false;
	const body = release.body ?? "";
	const tags = [readPublication(body)?.tag, readDraftTag(body)].filter(Boolean);
	if (tags.includes(tag) && tags.some((value) => value !== tag)) throw Error("Conflicting release identity metadata: " + release.id);
	return tags.includes(tag);
}
function findCanonicalRelease(releases, tag) {
	const matches = releases.flat().filter((release) => matchesCanonicalTag(release, tag));
	if (matches.length > 1) throw Error("Ambiguous release identity: " + tag);
	return matches[0] ?? null;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const release = findCanonicalRelease(JSON.parse(readFileSync(0, "utf8")), process.argv[2]);
	if (release) console.log(JSON.stringify(release));
}
export { matchesCanonicalTag as n, findCanonicalRelease as t };
