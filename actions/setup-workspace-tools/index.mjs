import { t as Command } from "../_chunks/commander-DJIKgZkp.mjs";
import { appendFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
// src/setup-workspace-tools/setup-workspace-tools.ts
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
// src/setup-workspace-tools/setup-workspace-tools-command.ts
/** Commander-powered CLI command and feature implementation. @module */
function createSetupWorkspaceToolsCommand() {
	return new Command().name("setup-workspace-tools").requiredOption("--workspace-tools-source <source>", "npm source or checkout reference").option("--mode <mode>", "resolve | bin-dir", "resolve").option("--workspace <path>", "GitHub workspace", process.env.GITHUB_WORKSPACE).option("--runner-temp <path>", "GitHub runner temporary directory", process.env.RUNNER_TEMP).option("--release-bin <path>", "Resolved workspace-release executable").option("--github-output <path>", "GitHub Actions output file", process.env.GITHUB_OUTPUT).action((opts) => {
		const entries = resolveSetupOutputs(opts);
		if (opts.githubOutput) appendFileSync(opts.githubOutput, Object.entries(entries).map(([key, value]) => `${key}=${value}\n`).join(""));
		else process.stdout.write(JSON.stringify(entries) + "\n");
	});
}
/** Invoke the Workspace Tools setup CLI explicitly. */
async function runSetupWorkspaceToolsCli(argv = process.argv) {
	await createSetupWorkspaceToolsCommand().parseAsync(argv);
}
// src/runtime/setup-workspace-tools-entry.ts
await runSetupWorkspaceToolsCli();
export {};
