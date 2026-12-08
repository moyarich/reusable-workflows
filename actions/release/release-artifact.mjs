import { pathToFileURL } from "node:url";
import { a as verifyArtifact, i as planPublishedAssetBackfill, n as artifactName, r as artifactTypes } from "./_chunks/release-artifact-D1oqfh-Q.mjs";
// ../workspace-tools/dist/release-publication/release-artifact-cli.js
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const [command, type, name, version, variant, file, digest] = process.argv.slice(2);
	if (!Object.hasOwn(artifactTypes, type)) throw Error("Unsupported artifact type");
	const identity = {
		type,
		name,
		version,
		variant
	};
	if (command === "name") console.log(artifactName(identity));
	else if (command === "verify") {
		artifactName(identity);
		console.log(verifyArtifact(file, identity, digest));
	} else throw Error("Unknown artifact command");
}
export { planPublishedAssetBackfill };
