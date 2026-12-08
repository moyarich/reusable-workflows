import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { a as verifyArtifact, o as verifyNpmZip, t as archiveChecksums } from "./_chunks/release-artifact-BnGYTeww.mjs";
import { n as validatePublication, t as readPublication } from "./_chunks/publication-XpXop5n6.mjs";
import { t as queryNpmField } from "./_chunks/npm-registry-COMgYglO.mjs";
import { i as recordPendingPublication, n as errorMessage, r as finalizeRelease, t as backfillRelease } from "./_chunks/finalize-staged-releases-8Sqc4UGY.mjs";
import { t as loadRegistryPolicy } from "./_chunks/registry-policy-cli-DaXWveWh.mjs";
// ../workspace-tools/dist/release-publication/verify-extension-publication.js
async function verifyExtensionPublication(info, target, options = {}) {
	const request = options.fetch ?? globalThis.fetch;
	const version = info.version;
	const enc = encodeURIComponent;
	async function json(url, init = {}) {
		const response = await request(url, {
			...init,
			redirect: "error",
			signal: AbortSignal.timeout(2e4)
		});
		if (response.status === 404) return null;
		if (!response.ok) throw Error("Store query failed: " + target.alias + " (" + response.status + ")");
		return response.json();
	}
	const type = target.query?.type;
	if (type === "openvsx") {
		const [publisher, name, extra] = info.package.split(".");
		if (!publisher || !name || extra) throw Error("Invalid VS Code extension ID");
		const data = await json("https://open-vsx.org/api/" + enc(publisher) + "/" + enc(name) + "/" + enc(version));
		return Boolean(data && !data.error && data.namespace === publisher && data.name === name && data.version === version);
	}
	if (type === "marketplace") {
		const data = await json("https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery", {
			method: "POST",
			headers: {
				"content-type": "application/json",
				accept: "application/json;api-version=7.1-preview.1"
			},
			body: JSON.stringify({
				filters: [{
					criteria: [{
						filterType: 7,
						value: info.package
					}],
					pageNumber: 1,
					pageSize: 1
				}],
				flags: 1
			})
		});
		return Boolean(data?.results?.some((result) => result.extensions?.some((extension) => (extension.publisher?.publisherName + "." + extension.extensionName).toLowerCase() === info.package.toLowerCase() && extension.versions?.some((entry) => entry.version === version && (!info.variant || entry.targetPlatform === info.variant)))));
	}
	if (type === "firefox") {
		const id = target.query?.addonId;
		if (!id || typeof id !== "string") throw Error("Missing Firefox add-on ID");
		const data = await json("https://addons.mozilla.org/api/v5/addons/addon/" + enc(id) + "/versions/" + enc(version) + "/");
		return Boolean(data?.version === version && data.file?.status === "public");
	}
	if (type === "chrome") {
		const { publisherId, extensionId } = target.query ?? {};
		if (!publisherId || !extensionId || !/^[a-p]{32}$/.test(extensionId)) throw Error("Invalid Chrome store identity");
		const env = options.env ?? process.env;
		if (!env.CHROME_CLIENT_ID || !env.CHROME_CLIENT_SECRET || !env.CHROME_REFRESH_TOKEN) throw Error("Missing Chrome status credentials");
		const token = await json("https://oauth2.googleapis.com/token", {
			method: "POST",
			body: new URLSearchParams({
				client_id: env.CHROME_CLIENT_ID,
				client_secret: env.CHROME_CLIENT_SECRET,
				refresh_token: env.CHROME_REFRESH_TOKEN,
				grant_type: "refresh_token"
			})
		});
		if (!token?.access_token) throw Error("Chrome OAuth response missing access token");
		const data = await json("https://chromewebstore.googleapis.com/v2/publishers/" + enc(publisherId) + "/items/" + enc(extensionId) + ":fetchStatus", { headers: { authorization: "Bearer " + token.access_token } });
		return Boolean(data?.publishedItemRevisionStatus?.distributionChannels?.some((channel) => channel.crxVersion === version && channel.deployPercentage > 0));
	}
	throw Error("Unsupported extension publication query: " + type);
}
// ../workspace-tools/dist/release-publication/query-publication.js
async function queryPublication(info, target, env = process.env) {
	if ((info.artifactType ?? "npm") !== "npm") return verifyExtensionPublication(info, target, { env });
	if (target.tokenSource === "custom-registry-token" && env.CUSTOM_REGISTRY_TOKEN) throw Error("Custom registry credentials require a trusted registry allowlist");
	const token = target.tokenSource === "npm-token" ? env.NPM_TOKEN : target.tokenSource === "github-token" ? env.GH_TOKEN : void 0;
	try {
		const dist = queryNpmField({
			name: info.package,
			version: info.version
		}, {
			url: target.url,
			token
		}, "dist");
		if (dist === null || dist === void 0) return false;
		if (typeof dist === "object") return dist;
		throw Error("Invalid registry response");
	} catch {
		throw Error("Registry query failed: " + target.alias);
	}
}
// ../workspace-tools/dist/release-finalize/staged-release-cli.js
async function main() {
	const e = process.env, repo = e.GITHUB_REPOSITORY;
	const gh = (...args) => execFileSync("gh", args, {
		encoding: "utf8",
		maxBuffer: 33554432
	});
	const get = (path) => JSON.parse(gh("api", path));
	const paginatedReleases = () => JSON.parse(gh("api", "--paginate", "--slurp", "repos/" + repo + "/releases?per_page=100")).flat();
	const api = {
		listReleases: paginatedReleases,
		updateBody: (id, body) => JSON.parse(gh("api", "--method", "PATCH", "repos/" + repo + "/releases/" + id, "-f", "body=" + body)),
		release: (id) => get("repos/" + repo + "/releases/" + id),
		commit: (tag) => get("repos/" + repo + "/commits/" + encodeURIComponent(tag)).sha,
		tagExists: (tag) => {
			if (!tag) return false;
			try {
				get("repos/" + repo + "/git/ref/tags/" + encodeURIComponent(tag));
				return true;
			} catch (error) {
				if (/HTTP 404/.test(String(error.stderr))) return false;
				throw error;
			}
		},
		publish: (id, tag) => {
			const result = JSON.parse(gh("api", "--method", "PATCH", "repos/" + repo + "/releases/" + id, "-F", "draft=false", "-f", "tag_name=" + tag));
			if (result.draft !== false || result.tag_name !== tag) throw Error("Release publication not confirmed");
		},
		archive: (asset, info, companionAssets) => {
			const dir = mkdtempSync(join(tmpdir(), "release-archive-"));
			try {
				const download = (asset) => execFileSync("gh", [
					"api",
					"-H",
					"Accept: application/octet-stream",
					"repos/" + repo + "/releases/assets/" + asset.id
				], { maxBuffer: 0x8000000 });
				const file = join(dir, "package.tgz");
				const bytes = download(asset);
				writeFileSync(file, bytes);
				const digest = "sha256:" + createHash("sha256").update(bytes).digest("hex");
				console.log("  Archive #" + asset.id + ": downloaded " + bytes.length + " bytes; expected " + asset.digest + "; calculated " + digest);
				if (asset.digest !== digest) throw Error("Release archive digest mismatch");
				verifyArtifact(file, {
					type: info.artifactType ?? "npm",
					name: info.package,
					version: info.version,
					variant: info.variant
				}, asset.digest ?? void 0);
				if (companionAssets) {
					const companions = companionAssets.filter((other) => other.id !== asset.id);
					if (companions.length > 1) throw Error("Ambiguous companion archive");
					for (const companion of companions) {
						if (companion.state !== "uploaded" || companion.name !== asset.name.replace(/\.tgz$/, ".zip")) throw Error("Cannot verify companion asset: " + companion.name);
						const zip = download(companion);
						const zipDigest = "sha256:" + createHash("sha256").update(zip).digest("hex");
						if (zip.length !== companion.size || zipDigest !== companion.digest) throw Error("Companion ZIP digest or size mismatch");
						const zipPath = join(dir, "package.zip");
						writeFileSync(zipPath, zip);
						verifyNpmZip(file, zipPath);
					}
				}
				return archiveChecksums(bytes);
			} finally {
				rmSync(dir, {
					recursive: true,
					force: true
				});
			}
		}
	};
	if (process.argv[2] === "mark") {
		const release = api.release(Number(e.RELEASE_ID));
		if (!release.draft || String(release.id) !== e.RELEASE_ID) throw Error("Release identity changed");
		const info = validatePublication({
			schemaVersion: 1,
			tag: e.RELEASE_TAG ?? "",
			commit: e.RELEASE_COMMIT ?? "",
			package: e.PACKAGE_NAME ?? "",
			version: e.PACKAGE_VERSION ?? "",
			targets: JSON.parse(e.TARGETS ?? "[]"),
			...e.ARTIFACT_TYPE && e.ARTIFACT_TYPE !== "npm" ? {
				artifactType: e.ARTIFACT_TYPE,
				variant: e.ARTIFACT_VARIANT ?? ""
			} : {}
		}, release);
		await recordPendingPublication(release, info, api);
		return;
	}
	const query = (info, target) => queryPublication(info, target, e);
	console.log("Discover GitHub releases in " + repo + " (" + (e.DRY_RUN === "false" ? "live" : "dry run") + ")");
	const releases = api.listReleases();
	if (e.BACKFILL_PACKAGE_PATTERN) {
		const targets = e.BACKFILL_TARGETS ? JSON.parse(e.BACKFILL_TARGETS) : loadRegistryPolicy(e.REGISTRY_DEFAULTS ?? "").requiredTargets;
		if (!Array.isArray(targets) || !targets.some((target) => target.required !== false)) throw Error("Backfill requires explicit required registry targets");
		const packagePattern = new RegExp("^(?:" + e.BACKFILL_PACKAGE_PATTERN + ")$");
		const summary = ["## Staged release metadata recovery", ""];
		for (const release of releases.filter((r) => r.draft)) {
			const registryRows = [];
			let status;
			try {
				status = await backfillRelease({
					release,
					releases,
					packagePattern,
					targets,
					api,
					query,
					dryRun: e.DRY_RUN !== "false",
					report: (target, outcome) => registryRows.push("  - " + target.alias + ": " + outcome),
					progress: (message) => console.log("  " + message)
				});
			} catch (error) {
				status = "blocked — " + errorMessage(error);
			}
			const tag = String(release.tag_name).replace(/[\r\n]/g, " ");
			summary.push("- " + tag + " (#" + release.id + "): " + status, ...registryRows);
		}
		if (summary.length === 2) summary.push("No drafts found.");
		const report = summary.join("\n") + "\n";
		console.log(report);
		if (e.GITHUB_STEP_SUMMARY) appendFileSync(e.GITHUB_STEP_SUMMARY, report);
		return;
	}
	let failed = false;
	let eligible = 0;
	let skipped = 0;
	const drafts = releases.filter((r) => r.draft && (!e.RELEASE_ID || String(r.id) === e.RELEASE_ID));
	const summary = (line) => {
		console.log(line);
		if (e.GITHUB_STEP_SUMMARY) appendFileSync(e.GITHUB_STEP_SUMMARY, line + "\n");
	};
	summary("## Staged release finalization");
	summary("\nMode: " + (e.DRY_RUN === "false" ? "Publish verified releases" : "Preview only") + "\n");
	summary("Found " + releases.length + " releases: " + releases.filter((r) => !r.draft).length + " published; " + drafts.length + " drafts in scope.");
	const counts = /* @__PURE__ */ new Map();
	for (const release of drafts) {
		const display = String(release.name || release.tag_name || "Unnamed release").replace(/[\r\n]/g, " ");
		const rows = /* @__PURE__ */ new Map();
		let label = display;
		console.log("Inspect release #" + release.id + ": " + display + " (" + release.assets.length + " assets)");
		try {
			const info = readPublication(release.body);
			if (!info) {
				skipped++;
				const duplicate = releases.some((r) => !r.draft && r.tag_name === release.tag_name);
				summary("- Release #" + release.id + " (" + display + "): skipped — " + (duplicate ? "version already published (duplicate draft)" : "no publication metadata; " + release.assets.length + " assets; registry destinations unknown; no registry query performed"));
				continue;
			}
			eligible++;
			label = info.package + "@" + info.version;
			console.log("Staged release: " + label + " (#" + release.id + "); canonical tag " + info.tag + "; required registries " + info.targets.filter((t) => t.required !== false).map((t) => t.alias).join(", "));
			const status = await finalizeRelease(release, api, query, e.DRY_RUN !== "false", (target, status) => {
				rows.set(target.alias, status);
				console.log("  [" + target.alias + "] " + status);
			}, (message) => console.log("  " + message));
			counts.set(status, (counts.get(status) ?? 0) + 1);
			summary("- [" + label + "](" + release.html_url + "): " + status + "\n" + [...rows].map(([alias, value]) => "  - " + alias + ": " + value + "\n").join(""));
		} catch (error) {
			failed = true;
			counts.set("blocked", (counts.get("blocked") ?? 0) + 1);
			console.error("Release " + release.id + ": " + errorMessage(error));
			summary("- " + label + " (#" + release.id + "): blocked — " + errorMessage(error) + "\n" + [...rows].map(([alias, value]) => "  - " + alias + ": " + value).join("\n"));
		}
	}
	summary("\nDrafts inspected: " + drafts.length + "; staged releases: " + eligible + "; skipped: " + skipped + ".");
	summary("\nDrafts created: 0");
	summary("Drafts updated: 0");
	summary("Drafts reused and published: " + (counts.get("published") ?? 0));
	summary("Drafts skipped: " + (skipped + (counts.get("skipped — canonical release already published") ?? 0)));
	summary("Drafts removed: 0");
	for (const [status, count] of counts) summary("- " + status + ": " + count);
	if (!eligible && !failed) summary("No staged releases require registry verification.");
	if (e.RELEASE_ID && !drafts.length) {
		if (!releases.find((r) => String(r.id) === e.RELEASE_ID)) {
			summary("Requested release ID not found.");
			failed = true;
		} else summary("Requested release is already published.");
	}
	if (failed) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
export { main, readPublication };
