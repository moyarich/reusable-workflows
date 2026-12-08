import { appendFileSync, readFileSync } from "node:fs";
import { t as require_dist } from "./dist-BM-YWw4n.mjs";
import { n as selectRegistryEntries, t as requireRegistryUrl } from "./registry-selection-PY1ivwQR.mjs";
// ../workspace-tools/dist/release-publication/registry-policy.js
var import_dist = require_dist();
/**
* Merge default and caller registry settings into one publication policy.
* @param defaults - Default registry configuration.
* @param overrides - Caller overrides merged by registry alias.
* @param selection - Registry alias or all enabled registries.
* @param urlOverride - Optional HTTPS endpoint override for a single-destination policy.
* @returns Selected targets, all required enabled targets, and installation registry and scope.
* @throws Error for invalid mappings, aliases, URLs, flags, publish modes, or disabled selections.
* @remarks Required destinations default to enabled registries unless explicitly marked optional.
*/
function resolveRegistryPolicy(defaults, overrides, selection, urlOverride = "") {
	const { enabled, selected, required } = selectRegistryEntries("npm", defaults?.registries, overrides.registries ?? {}, selection);
	if (urlOverride && selected.length !== 1) throw Error("URL override requires a single registry");
	if (urlOverride && enabled.length > 1) throw Error("Registry URL override requires repository registry configuration for multi-destination releases");
	const allTargets = enabled.map(([alias, entry]) => {
		const value = requireRegistryUrl(urlOverride || entry.url || "", alias);
		if (!["staged", "direct"].some((mode) => mode === (entry["publish-mode"] ?? "direct"))) throw Error("Invalid publish mode for " + alias);
		const backend = entry.backend ?? "custom";
		if (typeof backend !== "string" || !/^[a-z][a-z0-9_-]*$/.test(backend)) throw Error("Invalid backend for " + alias);
		return {
			alias,
			registry: backend,
			url: value,
			query: entry.query ?? {},
			tokenSource: entry["token-source"] ?? "custom-registry-token"
		};
	});
	const targets = allTargets.filter((target) => selected.some(([alias]) => alias === target.alias));
	if (!targets.length) throw Error("Selected registry is disabled");
	return {
		targets,
		requiredTargets: allTargets.filter((target) => required.some(([alias]) => alias === target.alias)),
		installRegistry: overrides["install-registry"] ?? defaults["install-registry"] ?? "",
		installScope: overrides["install-scope"] ?? defaults["install-scope"] ?? ""
	};
}
// ../workspace-tools/dist/release-finalize/registry-policy-cli.js
function loadRegistryPolicy(defaultPath, overridePath = "", selection = "all", urlOverride = "") {
	return resolveRegistryPolicy((0, import_dist.parse)(readFileSync(defaultPath, "utf8")), overridePath ? (0, import_dist.parse)(readFileSync(overridePath, "utf8")) : {}, selection, urlOverride);
}
var { CONFIG_FILE, SELECTION, URL_OVERRIDE, GITHUB_ENV, GITHUB_OUTPUT } = process.env;
var defaults = process.argv[2];
if (defaults && process.argv[1]?.endsWith("/registry-policy.mjs")) {
	const { targets, requiredTargets, installRegistry, installScope } = loadRegistryPolicy(defaults, CONFIG_FILE, SELECTION, URL_OVERRIDE);
	const single = targets.length === 1 ? targets[0] : null;
	if (!GITHUB_ENV || !GITHUB_OUTPUT) throw Error("GitHub Actions output paths are required");
	appendFileSync(GITHUB_ENV, [
		["REGISTRIES_JSON", JSON.stringify(targets)],
		["INSTALL_REGISTRY_URL", installRegistry],
		["INSTALL_REGISTRY_SCOPE", installScope],
		["EFFECTIVE_REGISTRY", single?.registry ?? "all"],
		["EFFECTIVE_REGISTRY_URL", single?.url ?? ""]
	].map(([key, value]) => key + "=" + value).join("\n") + "\n");
	appendFileSync(GITHUB_OUTPUT, "targets-json=" + JSON.stringify(targets) + "\nrequired-targets-json=" + JSON.stringify(requiredTargets) + "\n");
	console.log("Registry configuration selected: " + targets.map(({ alias }) => alias).join(", "));
}
export { loadRegistryPolicy as t };
