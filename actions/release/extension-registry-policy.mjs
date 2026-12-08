import { appendFileSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { t as require_dist } from "./_chunks/dist-BM-YWw4n.mjs";
import { n as selectRegistryEntries, t as requireRegistryUrl } from "./_chunks/registry-selection-PY1ivwQR.mjs";
// ../workspace-tools/dist/release-publication/extension-registry-policy.js
var import_dist = require_dist();
/** Resolve extension registry aliases while preserving artifact-specific override restrictions. */
function resolveExtensionRegistries(type, defaults, overrides, selection) {
	const { entries: configured, selected, required } = selectRegistryEntries(type, defaults, overrides, selection);
	for (const [alias, entry] of configured) if (type === "vscode") {
		requireRegistryUrl(entry.url, alias);
		if (typeof entry.backend !== "string" || typeof entry["publish-command"] !== "string" || typeof entry["token-source"] !== "string" || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(entry["token-source"]) || typeof entry["token-env"] !== "string" || !/^[A-Z][A-Z0-9_]*$/.test(entry["token-env"])) throw Error("Invalid registry publication configuration: " + alias);
	}
	return {
		aliases: [...configured.keys()],
		selected: selected.map(([alias]) => alias),
		required: required.map(([alias]) => alias),
		targets: selected.map(([alias, entry]) => ({
			...entry,
			alias
		})),
		requiredTargets: required.map(([alias, entry]) => ({
			...entry,
			alias
		}))
	};
}
// ../workspace-tools/dist/release-publication/extension-registry-policy-cli.js
var [type, defaultsFile] = process.argv.slice(2);
if (type !== "vscode" && type !== "browser") throw Error("Invalid extension artifact type");
var env = process.env;
var file = env.REGISTRIES_FILE || "";
if (file && (isAbsolute(file) || file.includes("\\") || file.split("/").includes(".."))) throw Error("Invalid registries-file path");
if (file) {
	const path = relative(realpathSync("."), realpathSync(resolve(file)));
	if (path === ".." || path.startsWith(".." + sep) || isAbsolute(path)) throw Error("Registry file outside repository");
}
var defaults = (0, import_dist.parse)(readFileSync(defaultsFile, "utf8"));
var overrides = file ? (0, import_dist.parse)(readFileSync(file, "utf8")) : { registries: {} };
var result = resolveExtensionRegistries(type, defaults?.registries, overrides?.registries ?? (type === "vscode" ? {} : void 0), env.REGISTRY_SELECTION || env.SELECTION || "all");
if (!env.GITHUB_OUTPUT || !env.GITHUB_STEP_SUMMARY) throw Error("Missing workflow outputs");
var outputs = type === "vscode" ? {
	selected: result.selected.join(","),
	"targets-json": JSON.stringify(result.targets),
	"required-targets-json": JSON.stringify(result.requiredTargets)
} : {
	chrome: String(result.selected.includes("chrome")),
	firefox: String(result.selected.includes("firefox")),
	"required-json": JSON.stringify(result.required),
	selected: result.selected.length === 2 ? "all" : result.selected[0]
};
appendFileSync(env.GITHUB_OUTPUT, Object.entries(outputs).map(([k, v]) => k + "=" + v).join("\n") + "\n");
appendFileSync(env.GITHUB_STEP_SUMMARY, "### Resolved extension registries\n\nSelected: " + result.selected.join(", ") + "\n\nRequired: " + result.required.join(", ") + "\n\nConfiguration: " + (file || "bundled defaults") + "\n");
export {};
