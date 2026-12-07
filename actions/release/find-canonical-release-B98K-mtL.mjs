import { t as readPublication } from "./publication-6vgnloSd.mjs";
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
// ../workspace-tools/dist/release-identity/release-marker.js
var versionedMarker = /<!--\s*release-draft-sync:(v\d+)\b([\s\S]*?)-->/g;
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
export { selectCanonicalRelease as n, findCanonicalRelease as t };
