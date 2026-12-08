import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { t as ensureReleaseRecord } from "./_chunks/release-record-Bpid15XV.mjs";
// ../workspace-tools/dist/release-publication/release-record-cli.js
var env = process.env;
var repo = env.GITHUB_REPOSITORY || "";
if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !env.GITHUB_OUTPUT) throw Error("Invalid workflow environment");
var path = "repos/" + repo + "/releases";
var gh = (args, fields) => JSON.parse(execFileSync("gh", [
	"api",
	...args,
	...fields ? ["--input", "-"] : []
], {
	encoding: "utf8",
	input: fields ? JSON.stringify(fields) : void 0,
	maxBuffer: 67108864
}));
var result = ensureReleaseRecord({
	list: () => gh([
		"--paginate",
		"--slurp",
		path + "?per_page=100"
	]),
	get: (id) => gh([path + "/" + id]),
	create: (fields) => gh([
		"--method",
		"POST",
		path
	], fields),
	update: (id, fields) => gh([
		"--method",
		"PATCH",
		path + "/" + id
	], fields),
	branchCommit: (branch) => gh(["repos/" + repo + "/git/ref/heads/" + branch]).object.sha
}, {
	tag: env.RELEASE_TAG || "",
	name: env.RELEASE_NAME || "",
	notes: readFileSync(env.NOTES_FILE || "", "utf8").replace(/\n+$/, ""),
	targetRef: env.TARGET_REF || "",
	targetCommit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
	draft: env.DRAFT === "true",
	expectedBranch: env.EXPECTED_BRANCH || "",
	expectedDraftId: env.EXISTING_DRAFT_ID || "",
	expectedDraftBody: env.EXPECTED_DRAFT_BODY || ""
});
appendFileSync(env.GITHUB_OUTPUT, Object.entries(result).map(([k, v]) => k + "=" + v).join("\n") + "\n");
console.log(JSON.stringify(result));
export {};
