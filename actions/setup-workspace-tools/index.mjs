import { appendFileSync, existsSync } from "node:fs";
import { parseArgs } from "node:util";
import "../_chunks/dist-CoSRBplQ.mjs";
import { dirname, join, resolve } from "node:path";
// ../workspace-tools/dist/setup-workspace-tools/setup-workspace-tools.js
/**
* Parse an explicit Workspace Tools installation source.
*
* @param source - Registry version, current checkout, or upstream Git reference.
* @returns The source mode and normalized version or ref.
* @throws Error when the source syntax or reference is invalid.
* @example
* parseWorkspaceToolsSource("registry:npm:latest");
* parseWorkspaceToolsSource("checkout:upstream;branch:main");
*/
function parseWorkspaceToolsSource(source) {
	if (source === "checkout:current") return {
		mode: "current",
		value: "",
		source
	};
	if (source.startsWith("registry:npm:")) {
		const value = source.slice(13);
		if (value !== "latest" && !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]+)?$/.test(value)) throw new Error("Expected npm latest or an explicit npm version");
		return {
			mode: "registry",
			value,
			source
		};
	}
	const match = /^checkout:upstream;(branch|tag|sha):(.+)$/.exec(source);
	if (match) {
		const [, kind, ref] = match;
		if (kind === "sha") {
			if (!/^[0-9a-fA-F]{40}$/.test(ref)) throw new Error("Expected a full 40-character SHA");
		} else if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(ref) || ref.includes("..")) throw new Error("Invalid Git ref");
		return {
			mode: "upstream",
			value: kind === "branch" ? `refs/heads/${ref}` : kind === "tag" ? `refs/tags/${ref}` : ref,
			source
		};
	}
	throw new Error(`Invalid workspace-tools source: ${source}`);
}
/**
* Resolve the directory containing the Workspace Tools executables.
*
* @param mode - Validated installation mode.
* @param paths - Checkout location, runner temporary directory, and optional
* installed workspace-release executable path.
* @returns The directory containing the CLI bundles.
* @throws Error when registry mode lacks an executable path.
*/
function resolveBinDir(mode, paths) {
	if (mode === "current") return join(paths.workspace, "packages/workspace-tools/dist/bin");
	if (mode === "upstream") return join(paths.runnerTemp, "workspace-tools-upstream/packages/workspace-tools/dist/bin");
	if (!paths.releaseBin) throw new Error("registry source requires the workspace-release executable path");
	return dirname(resolve(paths.releaseBin));
}
/**
* Verify that workspace-release and workspace-publish bundles exist.
*
* @param dir - Directory containing the installed CLI bundles.
* @throws Error when either required executable is missing.
*/
function validateBinDir(dir) {
	for (const cli of ["workspace-release.mjs", "workspace-publish.mjs"]) if (!existsSync(join(dir, cli))) throw new Error(`Workspace Tools CLI is missing: ${join(dir, cli)}`);
}
/** Resolve setup outputs independently of the command-line parser. */
function resolveSetupOutputs(opts) {
	const source = parseWorkspaceToolsSource(opts.workspaceToolsSource);
	if (opts.mode === "resolve") return {
		mode: source.mode,
		value: source.value
	};
	if (opts.mode !== "bin-dir") throw new Error("mode must be resolve or bin-dir");
	if (!opts.workspace || !opts.runnerTemp) throw new Error("workspace and runner-temp are required");
	const binDir = resolveBinDir(source.mode, {
		workspace: opts.workspace,
		runnerTemp: opts.runnerTemp,
		releaseBin: opts.releaseBin
	});
	validateBinDir(binDir);
	return {
		"bin-dir": binDir,
		source: source.source
	};
}
// src/setup-workspace-tools/action-entry.ts
var { values } = parseArgs({ options: {
	"workspace-tools-source": { type: "string" },
	mode: {
		type: "string",
		default: "resolve"
	},
	workspace: {
		type: "string",
		default: process.env.GITHUB_WORKSPACE
	},
	"runner-temp": {
		type: "string",
		default: process.env.RUNNER_TEMP
	},
	"release-bin": { type: "string" },
	"github-output": {
		type: "string",
		default: process.env.GITHUB_OUTPUT
	}
} });
if (values["workspace-tools-source"] === void 0) throw new Error("workspace-tools-source is required");
var entries = resolveSetupOutputs({
	workspaceToolsSource: values["workspace-tools-source"],
	mode: values.mode,
	workspace: values.workspace,
	runnerTemp: values["runner-temp"],
	releaseBin: values["release-bin"]
});
if (values["github-output"]) appendFileSync(values["github-output"], Object.entries(entries).map(([key, value]) => `${key}=${value}\n`).join(""));
else process.stdout.write(JSON.stringify(entries) + "\n");
export {};
