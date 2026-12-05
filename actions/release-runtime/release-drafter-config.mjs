import { readFileSync, writeFileSync } from "node:fs";
// ../workspace-tools/src/prepare-release/release-drafter-config.ts
/** Render the version-matched template for a package or repository draft. */
function renderReleaseDrafterConfig(template, options) {
	const { nameTemplate, tag, tagPrefix, packageName, packageDirectory, includePaths, version } = options;
	const versionToken = version || "$RESOLVED_VERSION";
	const releaseName = nameTemplate.replaceAll("{{VERSION}}", versionToken).replaceAll("$RESOLVED_VERSION", versionToken);
	const releaseTag = tag || tagPrefix + versionToken;
	const packageScoped = packageDirectory && packageDirectory !== ".";
	const pathsYaml = (includePaths.length ? includePaths : [packageScoped ? packageDirectory + "/**" : "**"]).map((path) => "        - " + JSON.stringify(path)).join("\n");
	const filter = packageName || packageScoped || includePaths.length ? "  - type: pre-include\n    when:\n      paths:\n" + pathsYaml + "\n\n" : "";
	const marker = packageName ? "  <!-- release-draft-sync:candidate package=" + packageName + " -->\n\n" : "";
	return template.replaceAll("{{PACKAGE_FILTER}}", filter).replaceAll("{{PACKAGE_MARKER}}", marker).replaceAll("{{INSTALL_SECTION}}", "").replaceAll("{{PACKAGE_NAME}}", packageName).replaceAll("{{PACKAGE_DIRECTORY}}", packageDirectory).replaceAll("{{PACKAGE_PATHS}}", pathsYaml).replaceAll("{{RELEASE_NAME_TEMPLATE}}", releaseName).replaceAll("{{TAG_TEMPLATE}}", releaseTag).replaceAll("{{TAG_PREFIX}}", tagPrefix);
}
// ../workspace-tools/src/prepare-release/release-drafter-config-cli.ts
var [template, output] = process.argv.slice(2);
var environment = process.env;
writeFileSync(output, renderReleaseDrafterConfig(readFileSync(template, "utf8"), {
	nameTemplate: environment.RELEASE_NAME_INPUT ?? "",
	tag: environment.RELEASE_TAG_INPUT ?? "",
	tagPrefix: environment.TAG_PREFIX ?? "",
	packageName: environment.PACKAGE_NAME ?? "",
	packageDirectory: environment.TARGET_PATH ?? ".",
	includePaths: JSON.parse(environment.INCLUDE_PATHS || "[]"),
	version: environment.INPUT_VERSION ?? ""
}));
export {};
