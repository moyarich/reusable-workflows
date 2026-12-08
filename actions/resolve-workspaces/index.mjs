import "../_chunks/dist-CoSRBplQ.mjs";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
// ../workspace-tools/dist/workspace/discovery.js
/**
* Compile a workspace path glob into an anchored regular expression.
* @param glob - Slash-separated pattern supporting *, **, and ?.
* @returns A regular expression matching the entire relative path.
* @remarks Other regular expression metacharacters are treated literally.
*/
function globRegex(glob) {
	let pattern = "^";
	for (let i = 0; i < glob.length; i++) {
		const c = glob[i];
		if (c === "*") {
			if (glob[i + 1] === "*") {
				i++;
				if (glob[i + 1] === "/") {
					i++;
					pattern += "(?:.*/)?";
				} else pattern += ".*";
			} else pattern += "[^/]*";
		} else if (c === "?") pattern += "[^/]";
		else pattern += (/* @__PURE__ */ new Set([
			".",
			"+",
			"^",
			"$",
			"(",
			")",
			"{",
			"}",
			"|",
			"[",
			"]",
			"\\"
		])).has(c) ? "\\" + c : c;
	}
	return new RegExp(pattern + "$");
}
function workspaceMatcher(patterns) {
	const normalized = patterns.map((pattern) => {
		const exclude = pattern.startsWith("!");
		return {
			exclude,
			value: (exclude ? pattern.slice(1) : pattern).replace(/^\.\//, "").replace(/\/$/, "")
		};
	});
	const include = normalized.filter(({ exclude, value }) => !exclude && value).map(({ value }) => globRegex(value));
	const exclude = normalized.filter((pattern) => pattern.exclude && pattern.value).map(({ value }) => globRegex(value));
	return (directory) => include.some((pattern) => pattern.test(directory)) && !exclude.some((pattern) => pattern.test(directory));
}
/**
* Discover declared workspace manifests from the working tree, including untracked files.
* @param root - Repository root directory.
* @param patterns - Inclusion globs and exclusion globs prefixed with !.
* @returns Sorted absolute package.json paths; generated and dependency directories are skipped.
*/
function workspaceManifestFiles(root, patterns) {
	if (!patterns.length) return [];
	const matches = workspaceMatcher(patterns);
	const result = [];
	function walk(directory) {
		for (const entry of readdirSync(directory, { withFileTypes: true })) {
			if (!entry.isDirectory() || [
				"node_modules",
				".git",
				".publish",
				"dist"
			].includes(entry.name)) continue;
			const full = path.join(directory, entry.name);
			const relative = path.relative(root, full).split(path.sep).join("/");
			const file = path.join(full, "package.json");
			if (matches(relative) && existsSync(file)) result.push(file);
			walk(full);
		}
	}
	walk(path.resolve(root));
	return result.sort();
}
/**
* Read workspace declarations from the root package.json.
* @param root - Directory containing the root manifest.
* @returns String patterns from array or object-form workspaces, or undefined when unavailable.
* @throws SyntaxError when the root manifest contains invalid JSON.
*/
function declaredWorkspacePatterns(root) {
	const file = path.join(root, "package.json");
	if (!existsSync(file)) return void 0;
	const manifest = JSON.parse(readFileSync(file, "utf8"));
	const patterns = Array.isArray(manifest.workspaces) ? manifest.workspaces : manifest.workspaces?.packages;
	return Array.isArray(patterns) ? patterns.filter((p) => typeof p === "string") : void 0;
}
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
// ../workspace-tools/dist/workspace/resolve-workspaces/workspace-rules.js
/** Pure workspace matching and publish dependency ordering. */
function batchesFor(packages) {
	const levels = dependencyLevels(new Map(packages.map((p) => [p.name, p.dependencies.filter((d) => d.publishDependency).map((d) => d.name)])), (name) => "Workspace publish dependency cycle: " + name);
	const waves = [];
	for (const [name, level] of levels) (waves[level] ??= []).push(name);
	return waves.map((wave) => wave.sort());
}
// ../workspace-tools/dist/workspace/resolve-workspaces/resolve-manifests.js
var fields = [
	"dependencies",
	"optionalDependencies",
	"peerDependencies"
];
function resolveWorkspaceManifests(all, packageSelector, range) {
	if (![
		"caret",
		"exact",
		"tilde"
	].includes(range)) throw new Error("Invalid range: " + range);
	const byName = /* @__PURE__ */ new Map();
	for (const item of all) {
		if (!item.pkg.name || !item.pkg.version) throw new Error("Missing name or version: " + item.directory);
		if (byName.has(item.pkg.name)) throw new Error("Duplicate workspace name: " + item.pkg.name);
		byName.set(item.pkg.name, item);
	}
	const chosen = packageSelector === "all" ? all : all.filter((item) => item.pkg.name === packageSelector || item.directory === packageSelector.replace(/\/$/, ""));
	if (!chosen.length) throw new Error("Unknown workspace selector: " + packageSelector);
	const selected = dependencyClosure(chosen.map((item) => item.pkg.name), (name) => {
		const item = byName.get(name);
		if (!item) return void 0;
		return [...Object.keys(item.pkg.dependencies ?? {}), ...Object.keys(item.pkg.optionalDependencies ?? {})];
	});
	const result = [];
	for (const item of all.filter((x) => selected.has(x.pkg.name))) {
		const next = structuredClone(item.pkg);
		const dependencies = [], changes = [];
		for (const field of fields) for (const [name, spec] of Object.entries(next[field] ?? {})) {
			const local = byName.get(name);
			if (!local) continue;
			const version = local.pkg.version;
			const resolved = range === "exact" ? version : (range === "caret" ? "^" : "~") + version;
			if (spec === "*" || spec === "x" || spec === "X") {
				(next[field] ??= {})[name] = resolved;
				changes.push({
					field,
					name,
					from: spec,
					to: resolved
				});
			}
			dependencies.push({
				name,
				field,
				original: spec,
				resolved: next[field]?.[name] ?? spec,
				version,
				publishDependency: field !== "peerDependencies" && selected.has(name)
			});
		}
		result.push({
			name: item.pkg.name,
			version: item.pkg.version,
			directory: item.directory,
			private: item.pkg.private === true,
			publishable: item.pkg.private !== true,
			dependencies,
			changes,
			manifest: next,
			absolute: item.absolute
		});
	}
	const graph = result.filter((p) => p.publishable);
	const graphNames = new Set(graph.map((p) => p.name));
	for (const item of graph) for (const dep of item.dependencies) if (dep.publishDependency && !graphNames.has(dep.name)) throw new Error(item.name + " depends on private/unselected package " + dep.name);
	return {
		result,
		graph,
		batches: batchesFor(graph)
	};
}
// ../workspace-tools/dist/workspace/resolve-workspaces/index.js
var read = async (file) => JSON.parse(await readFile(file, "utf8"));
var slash = (value) => value.split(path.sep).join("/");
async function resolveWorkspaces({ cwd = process.cwd(), packageSelector = "all", range = "caret", write = false, output = "resolve-workspaces.json" } = {}) {
	if (![
		"caret",
		"exact",
		"tilde"
	].includes(range)) throw new Error("Invalid range: " + range);
	const root = path.resolve(cwd);
	const patterns = declaredWorkspacePatterns(root);
	if (!patterns) throw new Error("No npm workspaces declared");
	const { result, graph, batches } = resolveWorkspaceManifests(await Promise.all(workspaceManifestFiles(root, patterns).map(async (file) => ({
		directory: slash(path.relative(root, path.dirname(file))),
		absolute: path.dirname(file),
		pkg: await read(file)
	}))), packageSelector, range);
	if (write) {
		for (const item of result) if (item.changes.length) await writeFile(path.join(item.absolute, "package.json"), JSON.stringify(item.manifest, null, 2) + "\n");
	}
	const report = {
		valid: true,
		selector: packageSelector,
		range,
		modified: write,
		summary: {
			workspaces: result.length,
			publishable: graph.length,
			dependenciesResolved: result.reduce((n, p) => n + p.changes.length, 0),
			batches: batches.length
		},
		packages: result.map(({ name, version, directory, private: isPrivate, publishable, dependencies, changes }) => ({
			name,
			version,
			directory,
			private: isPrivate,
			publishable,
			dependencies,
			changes
		})),
		publish: {
			order: batches.flat(),
			batches: batches.map((packages, level) => ({
				level,
				packages
			}))
		}
	};
	if (output) {
		const destination = path.resolve(root, output);
		await mkdir(path.dirname(destination), { recursive: true });
		await writeFile(destination, JSON.stringify(report, null, 2) + "\n");
	}
	return report;
}
async function runResolveWorkspacesAction() {
	const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--") && a.includes("=")).map((a) => {
		const i = a.indexOf("=");
		return [a.slice(2, i), a.slice(i + 1)];
	}));
	await resolveWorkspaces({
		cwd: args.cwd ?? process.cwd(),
		packageSelector: args.package ?? "all",
		range: args.range ?? "caret",
		output: args.output ?? "resolve-workspaces.json",
		write: process.argv.includes("--write")
	}).then((report) => console.log(JSON.stringify(report, null, 2))).catch((error) => {
		console.error(error);
		process.exitCode = 1;
	});
}
// src/resolve-workspaces/action-entry.ts
await runResolveWorkspacesAction();
export {};
