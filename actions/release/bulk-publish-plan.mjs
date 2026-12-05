import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
// ../workspace-tools/dist/workspace/dependency-graph.js
/** Return the selected nodes and their transitive local dependencies. */
function dependencyClosure(roots, dependencies) {
	const selected = /* @__PURE__ */ new Set();
	function include(name) {
		if (selected.has(name)) return;
		const local = dependencies(name);
		if (!local) return;
		selected.add(name);
		for (const dependency of local) include(dependency);
	}
	for (const root of roots) include(root);
	return selected;
}
/** Build dependency-first levels. Map insertion order is the depth-first publish order. */
function dependencyLevels(dependencies, cycleMessage) {
	const levels = /* @__PURE__ */ new Map();
	const visiting = /* @__PURE__ */ new Set();
	function level(name) {
		const known = levels.get(name);
		if (known !== void 0) return known;
		if (visiting.has(name)) throw Error(cycleMessage(name));
		visiting.add(name);
		let depth = 0;
		for (const dependency of dependencies.get(name) ?? []) if (dependencies.has(dependency)) depth = Math.max(depth, level(dependency) + 1);
		visiting.delete(name);
		levels.set(name, depth);
		return depth;
	}
	for (const name of dependencies.keys()) level(name);
	return levels;
}
// ../workspace-tools/dist/workspace/workspace.js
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
