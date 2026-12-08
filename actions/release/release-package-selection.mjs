import { o as __toESM } from "./_chunks/rolldown-runtime-DTMTOcZb.mjs";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { t as require_semver } from "./_chunks/semver-CoxGBs3M.mjs";
// ../workspace-tools/dist/prepare-release/release-package-selection.js
var import_semver = /* @__PURE__ */ __toESM(require_semver(), 1);
var fields = [
	"dependencies",
	"devDependencies",
	"peerDependencies",
	"optionalDependencies"
];
/**
* Determine whether changed files warrant release preparation.
* @param directory - Workspace-relative package directory.
* @param files - Changed repository-relative paths.
* @param previousManifest - Loads the prior manifest for a changed package.json.
* @param currentManifest - Loads the current manifest.
* @returns True for source changes or dependency changes; lockfile, changelog, and other manifest-only changes are ignored.
*/
function hasReleaseFileChanges(directory, files, previousManifest, currentManifest) {
	const prefix = directory === "." ? "" : directory + "/";
	return files.some((file) => {
		const relative = file.startsWith(prefix) ? file.slice(prefix.length) : file;
		if (relative !== "package.json") return relative !== "package-lock.json" && relative !== "CHANGELOG.md";
		const previous = previousManifest(file);
		const current = currentManifest();
		return fields.some((field) => JSON.stringify(Object.entries(previous[field] ?? {}).sort()) !== JSON.stringify(Object.entries(current[field] ?? {}).sort()));
	});
}
/**
* Detect dependencies whose declared semantic-version ranges exclude planned local versions.
* @param manifest - Package manifest to inspect.
* @param plannedVersions - Map of local package names to proposed versions.
* @returns True when a valid semver range excludes a planned version.
*/
function hasIncompatibleWorkspaceDependency(manifest, plannedVersions) {
	return fields.some((field) => Object.entries(manifest[field] ?? {}).some(([name, range]) => {
		const version = plannedVersions.get(name);
		return version !== void 0 && typeof range === "string" && import_semver.default.validRange(range) !== null && !import_semver.default.satisfies(version, range);
	}));
}
/**
* Select packages changed since their latest package-scoped tag and expand stable bump selections to affected dependents.
* @typeParam T - Package candidate type.
* @param root - Git checkout root.
* @param packages - Candidates to consider.
* @param bump - Version bump used to detect incompatible dependents; defaults to patch.
* @returns Selected candidates in input order.
* @throws Error when Git history or a required manifest cannot be read.
*/
function selectChangedDraftPackages(root, packages, bump = "patch") {
	const git = (...args) => execFileSync("git", args, {
		cwd: root,
		encoding: "utf8"
	}).trim();
	const manifests = /* @__PURE__ */ new Map();
	function manifest(pkg) {
		const cached = manifests.get(pkg.name);
		if (cached) return cached;
		const parsed = JSON.parse(readFileSync(resolve(root, pkg.directory, "package.json"), "utf8"));
		manifests.set(pkg.name, parsed);
		return parsed;
	}
	const selected = new Set(packages.filter((pkg) => {
		const prefix = pkg.directory === "." ? pkg.name : pkg.directory;
		const [latest] = git("tag", "--sort=-version:refname", "--list", prefix + "@*", pkg.name + "@*").split("\n");
		if (!latest) return true;
		const files = git("diff", "--name-only", latest, "HEAD", "--", pkg.directory).split("\n").filter(Boolean);
		return hasReleaseFileChanges(pkg.directory, files, (file) => JSON.parse(git("show", latest + ":" + file)), () => manifest(pkg));
	}).map(({ name }) => name));
	if (bump === "major" || bump === "minor" || bump === "patch") {
		const plannedVersions = /* @__PURE__ */ new Map();
		const rememberVersion = (pkg) => {
			const version = import_semver.default.coerce(manifest(pkg).version);
			const next = version && import_semver.default.inc(version, bump);
			if (next) plannedVersions.set(pkg.name, next);
		};
		for (const pkg of packages) if (selected.has(pkg.name)) rememberVersion(pkg);
		let added = true;
		while (added) {
			added = false;
			for (const pkg of packages) if (!selected.has(pkg.name) && hasIncompatibleWorkspaceDependency(manifest(pkg), plannedVersions)) {
				selected.add(pkg.name);
				rememberVersion(pkg);
				added = true;
			}
		}
	}
	return packages.filter(({ name }) => selected.has(name));
}
// ../workspace-tools/dist/prepare-release/release-package-selection-cli.js
var { PACKAGES_JSON, VERSION_BUMP } = process.env;
process.stdout.write(JSON.stringify(selectChangedDraftPackages(process.cwd(), JSON.parse(PACKAGES_JSON || "[]"), VERSION_BUMP || "patch")));
export {};
