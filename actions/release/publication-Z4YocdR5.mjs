import { n as artifactName } from "./release-artifact-CDfz8ZGl.mjs";
// ../workspace-tools/dist/release-publication/publication.js
var marker = /<!-- release-publication:v1 ([A-Za-z0-9+/=]+) -->/g;
function readPublication(body = "") {
	const matches = [...(body ?? "").matchAll(marker)];
	if (matches.length > 1) throw Error("Duplicate publication metadata");
	if (!matches.length) return null;
	return JSON.parse(Buffer.from(matches[0][1], "base64").toString("utf8"));
}
function writePublication(body, info) {
	const prior = readPublication(body);
	if (prior && JSON.stringify(prior) !== JSON.stringify(info)) throw Error("Publication metadata differs; reconcile explicitly");
	if (prior) return body;
	return body + "\n\n<!-- release-publication:v1 " + Buffer.from(JSON.stringify(info)).toString("base64") + " -->\n";
}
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
	return info;
}
/** Verify npm view dist metadata, which may be wrapped in a singleton array. */
function verifyRegistryDist(dist, archive, alias) {
	if (Array.isArray(dist)) {
		if (dist.length !== 1) throw Error("Ambiguous registry response: " + alias);
		dist = dist[0];
	}
	if (!dist || typeof dist !== "object" || Array.isArray(dist) || (dist.integrity ? typeof dist.integrity !== "string" || dist.integrity !== archive.integrity : typeof dist.shasum !== "string" || !dist.shasum || dist.shasum !== archive.sha1)) throw Error("Published artifact differs or checksum unavailable: " + alias);
	return true;
}
export { writePublication as i, validatePublication as n, verifyRegistryDist as r, readPublication as t };
