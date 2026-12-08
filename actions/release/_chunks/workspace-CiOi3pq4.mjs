// ../workspace-tools/dist/workspace/dependency-graph.js
/**
* Return local roots and all reachable local dependencies, ignoring names absent from the graph.
* @param roots - Starting package names.
* @param dependencies - Lookup returning local edges, or undefined for external packages.
* @returns Unique local package names in traversal order.
*/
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
/**
* Compute dependency-first levels using depth-first traversal.
* @param dependencies - Local nodes and outgoing dependency names.
* @param cycleMessage - Builds an error message for the node involved in a cycle.
* @returns Map of node names to levels, with leaves at level zero and dependencies inserted before dependents.
* @throws Error when a local dependency cycle is detected.
*/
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
/**
* Collect unique runtime and optional dependency names for publication ordering.
* @param manifest - Package manifest to inspect.
* @returns Dependency names; development and peer dependencies are excluded.
*/
function publishDependencyNames(manifest) {
	return [.../* @__PURE__ */ new Set([...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.optionalDependencies ?? {})])];
}
export { dependencyClosure as n, dependencyLevels as r, publishDependencyNames as t };
