import { n as artifactName } from "./release-artifact-D1oqfh-Q.mjs";
// ../workspace-tools/dist/release-publication/publication.js
var marker = /<!-- release-publication:v1 ([A-Za-z0-9+/=]+) -->/g;
/**
* Decode the publication metadata marker from GitHub release notes.
*
* @param body - Release body, or null when notes are absent.
* @returns Decoded metadata, or null when no marker exists.
* @throws Error if markers are duplicated or the encoded JSON is malformed.
* @remarks Decoding alone does not validate the publication contract.
*/
function readPublication(body = "") {
	const text = body ?? "";
	const claims = [...text.matchAll(/<!--\s*release-publication:/g)];
	if (claims.length > 1) throw Error("Duplicate publication metadata");
	if (!claims.length) return null;
	const matches = [...text.matchAll(marker)];
	if (matches.length !== 1) throw Error("Malformed or unsupported publication metadata");
	const encoded = matches[0][1];
	const bytes = Buffer.from(encoded, "base64");
	if (bytes.toString("base64") !== encoded) throw Error("Malformed publication metadata encoding");
	const value = JSON.parse(bytes.toString("utf8"));
	if (!value || typeof value !== "object" || Array.isArray(value) || !("schemaVersion" in value) || value.schemaVersion !== 1 || !("tag" in value) || typeof value.tag !== "string" || !value.tag) throw Error("Invalid publication metadata identity");
	return value;
}
/**
* Append publication metadata without replacing an existing identity.
*
* @param body - Existing release notes.
* @param info - Publication metadata to record.
* @returns Original notes when metadata matches, otherwise notes with a new marker.
* @throws Error when existing metadata differs.
*/
function writePublication(body, info) {
	const prior = readPublication(body);
	if (prior && JSON.stringify(prior) !== JSON.stringify(info)) throw Error("Publication metadata differs; reconcile explicitly");
	if (prior) return body;
	return body + "\n\n<!-- release-publication:v1 " + Buffer.from(JSON.stringify(info)).toString("base64") + " -->\n";
}
/**
* Validate a release's publication identity and registry policy.
*
* @param info - Publication metadata to validate.
* @param release - GitHub release draft status and actual tag.
* @returns The validated metadata.
* @throws Error for invalid identity, artifact, or registry configuration.
*/
function validatePublication(info, release) {
	const type = info.artifactType ?? "npm";
	artifactName({
		type,
		name: info.package,
		version: info.version,
		variant: info.variant
	});
	if (info.schemaVersion !== 1 || release.draft !== true && release.tag_name !== info.tag || !/^[a-f0-9]{40}$/.test(info.commit) || !/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(info.package) || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(info.version) || !(type === "npm" ? [info.package + "@" + info.version, "v" + info.version].includes(info.tag) : info.tag === "v" + info.version || info.tag.endsWith("@" + info.version)) || !Array.isArray(info.targets) || !info.targets.length) throw Error("Invalid release publication metadata");
	const aliases = /* @__PURE__ */ new Set();
	for (const t of info.targets) {
		const url = new URL(t.url);
		if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || !/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(t.alias) || aliases.has(t.alias) || t.required !== void 0 && typeof t.required !== "boolean" || type === "npm" && (![
			"npm-token",
			"github-token",
			"custom-registry-token"
		].includes(t.tokenSource ?? "") || (t.query?.type ?? "npm") !== "npm" || t.tokenSource === "github-token" && url.origin !== "https://npm.pkg.github.com" || t.tokenSource === "npm-token" && url.origin !== "https://registry.npmjs.org") || type === "vscode" && !["openvsx", "marketplace"].includes(t.query?.type ?? "") || type === "browser" && !["chrome", "firefox"].includes(t.query?.type ?? "")) throw Error("Invalid publication registry configuration");
		aliases.add(t.alias);
	}
	if (!info.targets.some((target) => target.required !== false)) throw Error("Publication metadata requires at least one required registry");
	return info;
}
/**
* Verify npm registry distribution metadata against a local archive.
*
* @param dist - Registry metadata, optionally wrapped in a singleton array.
* @param archive - Expected SHA-1 and integrity checksums.
* @param alias - Registry identifier used in diagnostics.
* @returns True when the published archive matches.
* @throws Error for ambiguous responses, missing checksums, or mismatched content.
*/
function verifyRegistryDist(dist, archive, alias) {
	if (Array.isArray(dist)) {
		if (dist.length !== 1) throw Error("Ambiguous registry response: " + alias);
		dist = dist[0];
	}
	if (!dist || typeof dist !== "object" || Array.isArray(dist) || (dist.integrity ? typeof dist.integrity !== "string" || dist.integrity !== archive.integrity : typeof dist.shasum !== "string" || !dist.shasum || dist.shasum !== archive.sha1)) throw Error("Published artifact differs or checksum unavailable: " + alias);
	return true;
}
export { writePublication as i, validatePublication as n, verifyRegistryDist as r, readPublication as t };
