import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { t as findCanonicalRelease } from "./_chunks/find-canonical-release-BoL__oxm.mjs";
import { n as verifyReleaseBranch, r as verifyReviewedDraft } from "./_chunks/publication-guards-DWDlgiap.mjs";
// ../workspace-tools/dist/release-publication/release-record.js
/** Reconcile one canonical release without replacing reviewed drafts. */
function ensureReleaseRecord(api, o) {
	const existing = findCanonicalRelease(api.list(), o.tag);
	if (o.expectedBranch) verifyReleaseBranch(o.targetCommit, api.branchCommit(o.expectedBranch));
	verifyReviewedDraft(existing, o.expectedDraftId, o.expectedDraftBody);
	let record;
	let action;
	if (existing && !existing.draft) {
		record = existing;
		action = "skipped";
	} else if (o.expectedDraftId) {
		if (!existing || !existing.draft || String(existing.id) !== o.expectedDraftId) throw Error("Selected draft changed or disappeared");
		record = api.get(existing.id);
		if (!record.draft || record.id !== existing.id || !findCanonicalRelease([record], o.tag)) throw Error("Selected draft changed or disappeared");
		verifyReviewedDraft(record, o.expectedDraftId, o.expectedDraftBody);
		if (!o.draft) {
			if (o.expectedBranch) verifyReleaseBranch(o.targetCommit, api.branchCommit(o.expectedBranch));
			api.update(record.id, {
				tag_name: o.tag,
				draft: false
			});
			record = api.get(record.id);
		}
		action = "reused";
	} else if (existing) {
		api.update(existing.id, {
			tag_name: o.tag,
			name: o.name,
			body: !o.draft && existing.body ? existing.body : o.notes,
			draft: o.draft
		});
		record = api.get(existing.id);
		if (record.id !== existing.id) throw Error("Selected release identity changed");
		action = o.draft ? "updated" : "reused";
	} else {
		record = api.create({
			tag_name: o.tag,
			name: o.name,
			body: o.notes,
			target_commitish: o.targetRef,
			draft: o.draft
		});
		action = "created";
	}
	if (!Number.isSafeInteger(record.id) || record.id <= 0 || !record.draft && record.tag_name !== o.tag) throw Error("GitHub release returned an unexpected identity");
	const verified = api.get(record.id);
	if (verified.id !== record.id || !verified.draft && verified.tag_name !== o.tag || verified.draft !== (action === "skipped" ? false : o.draft)) throw Error("GitHub release is not associated with the expected tag or state");
	return {
		id: verified.id,
		url: verified.html_url,
		status: verified.draft ? "draft" : "published",
		action
	};
}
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
