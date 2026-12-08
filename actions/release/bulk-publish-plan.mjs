import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { n as dependencyLevels, t as dependencyClosure } from "./_chunks/dependency-graph-5tWs-y_6.mjs";
// ../workspace-tools/dist/workspace/workspace.js
/**
* Collect unique runtime and optional dependency names for publication ordering.
* @param manifest - Package manifest to inspect.
* @returns Dependency names; development and peer dependencies are excluded.
*/
function publishDependencyNames(manifest) {
	return [.../* @__PURE__ */ new Set([...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.optionalDependencies ?? {})])];
}
// ../workspace-tools/dist/publish/bulk-publish-plan.js
function planBulkPublish(root, packages, selector) {
	const byName = new Map(packages.map((pkg) => [pkg.name, pkg]));
	const target = byName.get(selector) ?? packages.find(({ directory }) => directory === selector);
	const roots = selector === "all" ? packages : target ? [target] : [];
	if (!roots.length) throw Error("Unknown publishable package selector: " + selector);
	const graph = /* @__PURE__ */ new Map();
	const selected = dependencyClosure(roots.map(({ name }) => name), (name) => {
		const pkg = byName.get(name);
		if (!pkg) return;
		const local = publishDependencyNames(JSON.parse(readFileSync(resolve(root, pkg.directory, "package.json"), "utf8")));
		graph.set(name, local);
		return local;
	});
	const levels = dependencyLevels(graph, (name) => "Workspace dependency cycle involving " + name);
	const stages = Array.from({ length: Math.max(...levels.values()) + 1 }, () => []);
	for (const name of selected) stages[levels.get(name)].push(byName.get(name));
	return stages.map((stage) => stage.sort((a, b) => a.name.localeCompare(b.name)));
}
// ../workspace-tools/dist/publish/bulk-publish-plan-cli.js
var { PACKAGES_JSON, SELECTOR, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
if (!GITHUB_OUTPUT || !GITHUB_STEP_SUMMARY) throw Error("Expected GitHub Actions output paths");
var stages = planBulkPublish(process.cwd(), JSON.parse(PACKAGES_JSON ?? "{}").included, SELECTOR ?? "all");
var maxStages = 8;
if (stages.length > maxStages) throw Error(`Dependency graph has ${stages.length} levels; bulk workflow supports ${maxStages}. Extend staged jobs before publishing.`);
var count = stages.reduce((total, stage) => total + stage.length, 0);
var outputs = [`count=${count}`, `depth=${stages.length}`];
for (let stage = 0; stage < maxStages; stage++) outputs.push(`level-${stage}=${JSON.stringify({ include: stages[stage] ?? [] })}`);
appendFileSync(GITHUB_OUTPUT, outputs.join("\n") + "\n");
appendFileSync(GITHUB_STEP_SUMMARY, [
	"# npm publish dependency plan",
	"",
	`Selected ${count} package(s) in ${stages.length} stage(s).`,
	"",
	...stages.flatMap((stage, index) => [`Stage ${index + 1}: ${stage.map(({ name }) => name).join(", ")}`, ""])
].join("\n"));
export {};
