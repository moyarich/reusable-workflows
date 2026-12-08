import "../_chunks/dist-CoSRBplQ.mjs";
import { appendFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
// ../workspace-tools/dist/copy-files-to-another-repository/index.js
/**
* Validate synchronization inputs before performing Git operations.
*
* @param o - Source, destination, credentials, and copy options.
* @throws Error for unsafe paths, invalid references, missing credentials, or invalid modes.
*/
function validateOptions(o) {
	if (!/^[\w.-]+\/[\w.-]+$/.test(o.sourceRepository) || o.sourceRepository.split("/").some((part) => part === "." || part === "..")) throw new Error("Invalid source repository");
	if (!/^[\w.-][\w./-]*$/.test(o.sourceRef) || o.sourceRef.includes("..") || o.sourceRef.includes("//")) throw new Error("Invalid source ref");
	const parts = o.repository.split("/");
	if (parts.length !== 2 || parts.some((part) => !part || part === "." || part === "..") || !/^[\w.-]+\/[\w.-]+$/.test(o.repository)) throw new Error("Invalid repository");
	if (!/^[\w.-][\w./-]*$/.test(o.branch) || o.branch.includes("..") || o.branch.includes("//")) throw new Error("Invalid branch");
	if (o.mode !== void 0 && !["pull-request", "update-branch"].includes(o.mode)) throw new Error("Invalid copy mode");
	if (!o.token) throw new Error("Destination token is required");
	if (!existsSync(o.sourceDirectory) || !statSync(o.sourceDirectory).isDirectory()) throw new Error("Source directory not found");
	if (!Array.isArray(o.deleteFiles ?? [])) throw new Error("delete-files must be a JSON array");
	for (const file of o.deleteFiles ?? []) if (typeof file !== "string" || !file || /[\\:*?[\]]/.test(file) || [...file].some((character) => character.charCodeAt(0) < 32) || file.split("/").some((part) => !part || part === "." || part === ".." || part.toLowerCase() === ".git")) throw new Error("Unsafe delete-files path: " + file);
	if (!readdirSync(o.sourceDirectory).length && !(o.deleteFiles ?? []).length) throw new Error("Source directory is empty");
}
/**
* Synchronize prepared files into a destination GitHub repository.
*
* @param options - Source files, destination, credentials, and publication strategy.
* @returns Change and commit status, summary, and optional pull request details.
* @throws Error for invalid options, conflicts, or failed Git/GitHub operations.
* @remarks Requires git and gh on PATH. Defaults to pull-request mode;
* dry runs do not commit, push, or create pull requests.
*/
function copyFiles(options) {
	validateOptions(options);
	const temp = mkdtempSync(join(tmpdir(), "copy-repository-"));
	const destination = join(temp, "destination");
	const auth = "AUTHORIZATION: basic " + Buffer.from("x-access-token:" + options.token).toString("base64");
	const mode = options.mode ?? "pull-request";
	let pullRequestBranch = "automation/copy-workflows-" + createHash("sha256").update(JSON.stringify([
		options.sourceRepository,
		options.sourceRef,
		options.branch
	])).digest("hex").slice(0, 16);
	const git = (...args) => execFileSync("git", args, {
		cwd: destination,
		encoding: "utf8",
		maxBuffer: 16777216,
		stdio: [
			"ignore",
			"pipe",
			"pipe"
		]
	});
	const authenticatedGit = (...args) => git("-c", "http.extraheader=" + auth, ...args);
	const github = (...args) => execFileSync("gh", args, {
		cwd: destination,
		encoding: "utf8",
		env: {
			...process.env,
			GH_TOKEN: options.token
		},
		stdio: [
			"ignore",
			"pipe",
			"pipe"
		]
	});
	const existingPullRequest = () => JSON.parse(github("pr", "list", "--repo", options.repository, "--base", options.branch, "--head", pullRequestBranch, "--state", "open", "--json", "url,title", "--jq", ".[0] // {}").trim());
	try {
		execFileSync("git", [
			"-c",
			"http.extraheader=" + auth,
			"clone",
			"--depth",
			"1",
			"--branch",
			options.branch,
			"https://github.com/" + options.repository + ".git",
			destination
		], { stdio: [
			"ignore",
			"pipe",
			"pipe"
		] });
		let existingBranch = false;
		let existingBranchSha;
		let pullRequestUrl;
		let pullRequestTitle;
		let pullRequestStatus;
		if (mode === "pull-request") {
			existingBranchSha = authenticatedGit("ls-remote", "--heads", "origin", "refs/heads/" + pullRequestBranch).trim().split(/\s+/)[0] || void 0;
			existingBranch = Boolean(existingBranchSha);
			if (existingBranch) {
				const existing = existingPullRequest();
				pullRequestUrl = existing.url;
				pullRequestTitle = existing.title;
				if (pullRequestUrl) pullRequestStatus = "existing";
				if (!pullRequestUrl) {
					pullRequestBranch += "-" + randomUUID().slice(0, 8);
					existingBranch = false;
				}
			}
			if (!pullRequestUrl) {
				const candidates = JSON.parse(github("pr", "list", "--repo", options.repository, "--base", options.branch, "--state", "open", "--limit", "100", "--json", "number,url,title,body,headRefName").trim());
				const match = Array.isArray(candidates) ? candidates.filter((pr) => pr.headRefName.startsWith("automation/copy-workflows-") && pr.body?.includes(`Synchronize prepared files from ${options.sourceRepository} at ${options.sourceRef}.`)).sort((a, b) => a.number - b.number)[0] : void 0;
				if (match) {
					const sha = authenticatedGit("ls-remote", "--heads", "origin", "refs/heads/" + match.headRefName).trim().split(/\s+/)[0];
					if (sha) {
						pullRequestBranch = match.headRefName;
						existingBranch = true;
						existingBranchSha = sha;
						pullRequestUrl = match.url;
						pullRequestTitle = match.title;
						pullRequestStatus = "existing";
					}
				}
			}
			git("checkout", "-b", pullRequestBranch);
			if (pullRequestUrl && existingBranchSha) {
				authenticatedGit("fetch", "--unshallow", "origin", options.branch, pullRequestBranch);
				const ancestor = git("merge-base", "HEAD", existingBranchSha).trim();
				if (!ancestor) throw new Error("Cannot determine synchronization PR merge base");
				const selected = /* @__PURE__ */ new Set();
				function collect(directory, prefix = "") {
					for (const name of readdirSync(directory)) {
						const file = join(directory, name);
						const relative = prefix + name;
						if (lstatSync(file).isDirectory()) collect(file, relative + "/");
						else selected.add(relative);
					}
				}
				collect(options.sourceDirectory);
				const deletedOnBase = new Set(git("diff", "--diff-filter=D", "--name-only", "--no-renames", "-z", ancestor, "HEAD").split("\0").filter(Boolean));
				const pending = git("diff", "--name-only", "--no-renames", "-z", ancestor, existingBranchSha).split("\0").filter(Boolean).filter((file) => !selected.has(file) && !deletedOnBase.has(file) && !(options.deleteFiles ?? []).includes(file));
				for (let offset = 0; offset < pending.length; offset += 100) {
					const patchFile = join(temp, "pending.patch");
					git("diff", "--binary", "--no-renames", "--output=" + patchFile, ancestor, existingBranchSha, "--", ...pending.slice(offset, offset + 100).map((file) => ":(literal)" + file));
					git("apply", "--3way", "--index", patchFile);
				}
			}
		}
		const deletionSummary = [];
		for (const file of new Set(options.deleteFiles ?? [])) {
			if (existsSync(join(options.sourceDirectory, file))) throw new Error("Cannot copy and delete the same path: " + file);
			const pathspec = ":(literal)" + file;
			const tracked = git("ls-files", "-z", "--", pathspec).split("\0").filter(Boolean);
			if (tracked.some((path) => path !== file)) throw new Error("Refusing to delete a directory: " + file);
			const inPendingPr = existingBranchSha && pullRequestUrl && git("ls-tree", "--name-only", existingBranchSha, "--", file).trim() === file;
			if (tracked.includes(file)) git("rm", "-f", "--", pathspec);
			deletionSummary.push(file + ": " + (tracked.includes(file) || inPendingPr ? options.dryRun ? "would delete" : "deleted" : "already absent"));
		}
		for (const name of readdirSync(options.sourceDirectory)) {
			if (name === ".git") throw new Error("Refusing to copy .git");
			if (lstatSync(resolve(options.sourceDirectory, name)).isSymbolicLink()) throw new Error("Refusing symbolic-link source: " + name);
			const target = join(destination, name);
			mkdirSync(dirname(target), { recursive: true });
			cpSync(resolve(options.sourceDirectory, name), target, {
				recursive: true,
				force: true,
				dereference: false
			});
		}
		git("add", "-A");
		const hasBaseChanges = git("diff", "--cached", "--name-only").trim().length > 0;
		const changed = pullRequestUrl && existingBranchSha ? git("diff", "--cached", "--name-only", existingBranchSha).trim().length > 0 || git("merge-base", "HEAD", existingBranchSha).trim() !== git("rev-parse", "HEAD").trim() : hasBaseChanges;
		const summary = (changed ? git("diff", "--cached", "--stat", ...pullRequestUrl && existingBranchSha ? [existingBranchSha] : []) || "Refresh PR base" : "No changes") + (deletionSummary.length ? "\n\nDeletion results:\n" + deletionSummary.join("\n") : "");
		if (options.dryRun) return {
			changed,
			committed: false,
			summary,
			pullRequestUrl,
			pullRequestTitle,
			pullRequestStatus
		};
		if (!changed) return {
			changed,
			committed: false,
			summary,
			pullRequestUrl,
			pullRequestTitle,
			pullRequestStatus
		};
		git("config", "user.name", "github-actions[bot]");
		git("config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com");
		git("commit", ...hasBaseChanges ? [] : ["--allow-empty"], "-m", options.message);
		authenticatedGit("push", ...mode === "pull-request" && existingBranch && existingBranchSha ? [`--force-with-lease=refs/heads/${pullRequestBranch}:${existingBranchSha}`] : [], "origin", "HEAD:" + (mode === "pull-request" ? pullRequestBranch : options.branch));
		pullRequestUrl = mode === "pull-request" ? pullRequestUrl || github("pr", "create", "--repo", options.repository, "--base", options.branch, "--head", pullRequestBranch, "--title", options.message, "--body", `Synchronize prepared files from ${options.sourceRepository} at ${options.sourceRef}.`).trim() : void 0;
		if (mode === "pull-request" && pullRequestStatus !== "existing") {
			pullRequestTitle = options.message;
			pullRequestStatus = "created";
		}
		return {
			changed: true,
			committed: true,
			summary,
			pullRequestUrl,
			pullRequestTitle,
			pullRequestStatus
		};
	} finally {
		rmSync(temp, {
			recursive: true,
			force: true
		});
	}
}
function runCopyAction() {
	const dryRun = process.env.COPY_DRY_RUN ?? "true";
	if (dryRun !== "true" && dryRun !== "false") throw new Error("dry-run must be true or false");
	const result = copyFiles({
		mode: process.env.COPY_MODE ?? "pull-request",
		sourceRepository: process.env.COPY_SOURCE_REPO ?? "",
		sourceRef: process.env.COPY_SOURCE_REF ?? "main",
		sourceDirectory: process.env.COPY_SOURCE ?? "",
		repository: process.env.COPY_DEST ?? "",
		branch: process.env.COPY_BRANCH ?? "main",
		token: process.env.COPY_TOKEN ?? "",
		deleteFiles: JSON.parse(process.env.COPY_DELETE_FILES || "[]"),
		dryRun: dryRun === "true",
		message: process.env.COPY_MESSAGE ?? "chore: synchronize repository files"
	});
	if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "changed=" + result.changed + "\ncommitted=" + result.committed + "\npull-request-url=" + (result.pullRequestUrl ?? "") + "\npull-request-title=" + (result.pullRequestTitle ?? "") + "\npull-request-status=" + (result.pullRequestStatus ?? "") + "\n");
	if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, "### " + process.env.COPY_DEST + "\n" + (result.pullRequestUrl ? `PR: [${result.pullRequestTitle ?? "Existing pull request"}](${result.pullRequestUrl}) (${result.pullRequestStatus})\n\n` : "") + "```\n" + result.summary + "\n```\n");
}
// src/copy-files-to-another-repository/action-entry.ts
runCopyAction();
export {};
