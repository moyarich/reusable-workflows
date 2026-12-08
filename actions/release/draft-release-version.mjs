import { o as __toESM } from "./_chunks/rolldown-runtime-DTMTOcZb.mjs";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { t as require_semver } from "./_chunks/semver-CoxGBs3M.mjs";
// ../workspace-tools/dist/release-identity/draft-release-version.js
var import_semver = /* @__PURE__ */ __toESM(require_semver(), 1);
var bumps = [
	"major",
	"minor",
	"patch",
	"premajor",
	"preminor",
	"prepatch",
	"prerelease"
];
function parseVersion(value) {
	const version = /^\d+\.\d+\.\d+/.test(value) ? import_semver.default.parse(value) : null;
	if (!version) throw Error("Invalid semantic version: " + value);
	return version;
}
function bumpVersion(baseline, bump) {
	const version = parseVersion(baseline);
	const core = `${version.major}.${version.minor}.${version.patch}`;
	if (bump === "prerelease" && version.prerelease.length) {
		const parts = [...version.prerelease];
		const last = parts.at(-1);
		if (typeof last === "number") parts[parts.length - 1] = last + 1;
		else parts.push(0);
		return core + "-" + parts.join(".");
	}
	return import_semver.default.inc(core, bump) ?? "";
}
/**
* Resolve a draft version without modifying manifests or publishing a release.
* @param options - Persistent and planned versions, selection mode, prior tag, and manifest reader.
* @returns Resolved semantic version, or an empty string when an automatic draft has no newer prepared version.
* @throws Error for invalid versions, unsupported modes or bumps, or a missing exact target.
* @remarks Persistent and planned versions take precedence over explicit version selection.
*/
function resolveDraftReleaseVersion(options) {
	const { persistent, planned, explicit = "", mode, bump = "patch", exact, previousTag = "", prefix = "", initial, readManifest } = options;
	let version = explicit;
	if (persistent || planned) version = persistent || planned;
	else if (mode === "exact") {
		if (!exact) throw Error("exact-version is required for exact mode");
		version = exact;
	} else if (mode === "package-json") version = readManifest();
	else if ((!mode || mode === "auto") && !explicit && previousTag) {
		const current = readManifest(true);
		version = current && previousTag.startsWith(prefix) && import_semver.default.gt(parseVersion(current), parseVersion(previousTag.slice(prefix.length))) ? current : "";
	} else if (mode === "auto" || mode === "bump" || !mode && !explicit) {
		const kind = bump || "patch";
		if (!bumps.includes(kind)) throw Error("Invalid version bump: " + kind);
		const previous = previousTag.startsWith(prefix) ? previousTag.slice(prefix.length) : "";
		const current = readManifest();
		if (current) parseVersion(current);
		version = !previous && mode !== "bump" ? explicit || initial : bumpVersion(mode === "bump" ? current || previous || initial : previous, kind);
	} else if (mode) throw Error("Invalid version mode: " + mode);
	if (version) parseVersion(version);
	return version;
}
// ../workspace-tools/dist/release-identity/draft-release-version-cli.js
var e = process.env;
if (!e.GITHUB_OUTPUT) throw Error("Expected GITHUB_OUTPUT");
var version = resolveDraftReleaseVersion({
	persistent: e.PERSISTENT_VERSION,
	planned: e.PLANNED_VERSION,
	explicit: e.EXPLICIT,
	mode: e.MODE,
	bump: e.BUMP,
	exact: e.EXACT,
	previousTag: e.PREVIOUS_TAG,
	prefix: e.PREFIX,
	initial: e.INITIAL ?? "",
	readManifest(prepared) {
		const directory = prepared && e.TARGET_PATH || e.DIRECTORY || ".";
		try {
			return JSON.parse(readFileSync(join(directory, "package.json"), "utf8")).version ?? "";
		} catch (error) {
			if (e.MODE !== "package-json" && error.code === "ENOENT") return "";
			throw error;
		}
	}
});
appendFileSync(e.GITHUB_OUTPUT, "version=" + version + "\n");
export {};
