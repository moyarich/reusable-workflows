import { appendFileSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
// ../workspace-tools/dist/release-publication/publication-content.js
/** Extract the exact version section, retaining its heading for publication.
* Unlike draft generation, publication never falls back to Unreleased.
*/
function publicationChangelogSection(markdown, version) {
	const lines = markdown.split(/\r?\n/);
	let fence;
	let start = -1;
	let end = lines.length;
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
		if (marker) {
			if (!fence) fence = marker[1];
			else if (marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = void 0;
			continue;
		}
		if (fence || !/^##[ \t]+/.test(line)) continue;
		const heading = line.replace(/^##[ \t]+/, "").trim();
		const matches = heading === "[" + version + "]" || heading.startsWith("[" + version + "] ") || heading === version || heading.startsWith(version + " ");
		if (start >= 0) {
			end = i;
			break;
		}
		if (matches) start = i;
	}
	return start < 0 ? "" : lines.slice(start, end).join("\n").trimEnd();
}
/** Resolve publication notes without generating or modifying reviewed content. */
function resolvePublicationContent(options) {
	const section = publicationChangelogSection(options.changelog, options.version);
	const source = options.existingDraftBody !== void 0 ? "existing-draft" : options.override ? "override" : "changelog";
	const content = options.existingDraftBody ?? (options.override || section);
	if (!content && source !== "existing-draft") throw Error("No release section for " + options.version + " and no release-notes override was supplied.");
	return {
		section,
		content,
		source
	};
}
// ../workspace-tools/dist/release-publication/publication-content-cli.js
var env = process.env;
var changelog = env.CHANGELOG_FILE || "";
var draft = env.EXISTING_DRAFT_ID ? JSON.parse(readFileSync(0, "utf8")) : void 0;
if (draft && (String(draft.id) !== env.EXISTING_DRAFT_ID || draft.body != null && typeof draft.body !== "string")) throw Error("Unexpected selected release response");
if (env.EXISTING_DRAFT_ID && !draft) throw Error("Selected release response missing");
var result = resolvePublicationContent({
	changelog: statSync(changelog, { throwIfNoEntry: false })?.isFile() ? readFileSync(changelog, "utf8") : "",
	version: env.VERSION || "",
	override: env.RELEASE_NOTES || "",
	existingDraftBody: draft ? draft.body ?? "" : void 0
});
var directory = env.RUNNER_TEMP;
if (!directory || !env.GITHUB_OUTPUT) throw Error("Missing workflow output directory");
var section = join(directory, "changelog-section.md");
var content = join(directory, "release-content.md");
writeFileSync(section, result.section + "\n");
writeFileSync(content, result.content + (result.content.endsWith("\n") ? "" : "\n"));
appendFileSync(env.GITHUB_OUTPUT, "file=" + content + "\nrelease-content-file=" + content + "\nchangelog-section-file=" + section + "\nsource=" + result.source + "\n");
export {};
