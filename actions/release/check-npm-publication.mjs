import { readFileSync } from "node:fs";
import { a as verifyArtifact, t as archiveChecksums } from "./_chunks/release-artifact-BnGYTeww.mjs";
import { r as verifyRegistryDist } from "./_chunks/publication-XpXop5n6.mjs";
import { t as queryNpmField } from "./_chunks/npm-registry-COMgYglO.mjs";
// ../workspace-tools/dist/release-publication/npm-publication-check-cli.js
var [name, version, file] = process.argv.slice(2);
var { REGISTRY_URL: registryUrl, REGISTRY_TOKEN: token } = process.env;
if (!registryUrl || new URL(registryUrl).protocol !== "https:") throw Error("Expected an HTTPS registry URL");
try {
	verifyArtifact(file, {
		type: "npm",
		name,
		version
	});
} catch (error) {
	throw Error("Canonical artifact identity mismatch", { cause: error });
}
var result = queryNpmField({
	name,
	version
}, {
	url: registryUrl,
	token
}, "dist");
if (result === null) console.log("missing");
else {
	const dist = Array.isArray(result) && result.length === 1 ? result[0] : result;
	if (!dist?.integrity && !dist?.shasum) console.log("unverified");
	else {
		const checksums = archiveChecksums(readFileSync(file));
		let state = "identical";
		try {
			verifyRegistryDist(dist, checksums, registryUrl);
		} catch {
			state = "different";
		}
		console.log(state);
	}
}
export {};
