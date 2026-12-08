import "./rolldown-runtime-DTMTOcZb.mjs";
import { readFileSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { t as require_semver } from "./semver-CoxGBs3M.mjs";
import { n as artifactName } from "./release-artifact-BnGYTeww.mjs";
require_semver();
/** Resolve an explicitly selected extension package without requiring workspace membership. */
function resolveExtensionReleaseTarget(root, directory, artifactType, tagPrefix = "v", requestedTag = "") {
	if (!["vscode", "browser"].includes(artifactType)) throw Error("Unsupported extension artifact type");
	const base = resolve(root);
	if (!directory || isAbsolute(directory) || directory.includes("\\") || directory.split("/").includes("..")) throw Error("Invalid extension directory");
	const normalized = relative(base, resolve(base, directory)).split(sep).join("/") || ".";
	const manifest = JSON.parse(readFileSync(resolve(base, normalized, "package.json"), "utf8"));
	const { name, version } = manifest;
	if (typeof name !== "string" || typeof version !== "string") throw Error("Invalid extension package identity");
	if (artifactType === "vscode" && (typeof manifest.publisher !== "string" || !manifest.publisher || typeof manifest.engines?.vscode !== "string" || !manifest.engines.vscode || name.startsWith("@"))) throw Error("Invalid VS Code extension manifest: " + normalized);
	const identity = artifactType === "vscode" ? manifest.publisher + "." + name : name;
	artifactName({
		type: artifactType,
		name: identity,
		version
	});
	const tag = requestedTag || tagPrefix + version;
	if (!tag || /\s/.test(tag)) throw Error("Invalid release tag");
	return {
		scope: "package",
		artifactType,
		directory: normalized,
		name: identity,
		version,
		tag
	};
}
export { resolveExtensionReleaseTarget as t };
