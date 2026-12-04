import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export function validateReceipt(receipt, repository, runId) {
  const r = receipt;
  if (
    r.schemaVersion !== 1 ||
    r.repository !== repository ||
    r.runId !== String(runId) ||
    !/^\d+$/.test(r.releaseId) ||
    !/^[a-f0-9]{40}$/.test(r.commit) ||
    !/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(r.package) ||
    !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(
      r.version,
    ) ||
    ![r.package + "@" + r.version, "v" + r.version].includes(r.tag) ||
    typeof r.name !== "string" ||
    !Array.isArray(r.targets) ||
    !r.targets.length ||
    !r.targets.some((t) => t.publishGithubRelease === true)
  )
    throw Error("Invalid staged release receipt");
  const aliases = new Set();
  for (const t of r.targets) {
    const url = new URL(t.url);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(t.alias) ||
      aliases.has(t.alias) ||
      !["npm-token", "github-token", "custom-registry-token"].includes(
        t.tokenSource,
      ) ||
      (t.query?.type ?? "npm") !== "npm" ||
      (t.tokenSource === "github-token" &&
        url.origin !== "https://npm.pkg.github.com") ||
      (t.tokenSource === "npm-token" &&
        url.origin !== "https://registry.npmjs.org")
    )
      throw Error("Invalid receipt registry configuration");
    aliases.add(t.alias);
  }
  return r;
}

export async function finalizeReceipt(r, api, query, dryRun) {
  const release = await api.release(r.releaseId);
  if (release.tag_name !== r.tag || release.name !== r.name)
    throw Error("Release identity changed: " + r.tag);
  if (!release.draft) return "already published";
  if ((await api.commit(r.tag)) !== r.commit)
    throw Error("Canonical release tag changed: " + r.tag);
  const versions = await Promise.all(r.targets.map((t) => query(r, t)));
  if (!versions.every(Boolean)) return "awaiting registry publication";
  const current = await api.release(r.releaseId);
  if (current.tag_name !== r.tag || current.name !== r.name)
    throw Error("Release identity changed: " + r.tag);
  if (!current.draft) return "already published";
  if ((await api.commit(r.tag)) !== r.commit)
    throw Error("Canonical release tag changed: " + r.tag);
  if (dryRun) return "ready (preview)";
  await api.publish(r.releaseId);
  return "published";
}

async function main() {
  const e = process.env;
  const repo = e.GITHUB_REPOSITORY;
  const workflow = e.PUBLISH_WORKFLOW;
  if (!/^[a-zA-Z0-9_.-]+\.ya?ml$/.test(workflow))
    throw Error("Invalid publication workflow filename");
  const gh = (...args) =>
    execFileSync("gh", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  const get = (path) => JSON.parse(gh("api", path));
  const pages = (path) =>
    JSON.parse(gh("api", "--paginate", "--slurp", path)).flat();
  const workflowId = get("repos/" + repo + "/actions/workflows/" + workflow).id;
  const artifacts = pages("repos/" + repo + "/actions/artifacts?per_page=100")
    .flatMap((p) => p.artifacts)
    .filter(
      (a) => !a.expired && /^staged-release-receipt-[a-f0-9]{24}$/.test(a.name),
    );
  const api = {
    release: (id) => get("repos/" + repo + "/releases/" + id),
    commit: (tag) =>
      get("repos/" + repo + "/commits/" + encodeURIComponent(tag)).sha,
    publish: (id) => {
      const result = JSON.parse(
        gh(
          "api",
          "--method",
          "PATCH",
          "repos/" + repo + "/releases/" + id,
          "-F",
          "draft=false",
        ),
      );
      if (result.draft !== false)
        throw Error("Release publication not confirmed");
    },
  };
  const query = (r, t) => {
    const directory = mkdtempSync(join(tmpdir(), "staged-registry-"));
    try {
      const url = new URL(t.url);
      const token = {
        "npm-token": e.NPM_TOKEN,
        "github-token": e.GH_TOKEN,
        "custom-registry-token": e.CUSTOM_REGISTRY_TOKEN,
      }[t.tokenSource];
      const npmrc = join(directory, ".npmrc");
      const scope = r.package.startsWith("@")
        ? r.package.split("/")[0] + ":registry=" + t.url + "\n"
        : "";
      writeFileSync(
        npmrc,
        "registry=" +
          t.url +
          "\n" +
          scope +
          (token
            ? "//" +
              url.host +
              url.pathname.replace(/\/$/, "") +
              "/:_authToken=" +
              token +
              "\n"
            : ""),
        { mode: 0o600 },
      );
      try {
        const result = execFileSync(
          "npm",
          [
            "view",
            r.package + "@" + r.version,
            "version",
            "--json",
            "--prefer-online",
            "--fetch-retries=1",
            "--fetch-timeout=20000",
            "--registry=" + t.url,
            "--userconfig=" + npmrc,
          ],
          {
            cwd: directory,
            encoding: "utf8",
            stdio: ["ignore", "pipe", "pipe"],
          },
        );
        return JSON.parse(result) === r.version;
      } catch (error) {
        if (/E404|404 Not Found/.test(String(error.stderr))) return false;
        throw Error("Registry query failed: " + t.alias);
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  };
  const seen = new Set();
  const runs = new Map();
  let failed = false;
  for (const artifact of artifacts) {
    const id = artifact.workflow_run?.id;
    if (!id) continue;
    try {
      if (!runs.has(id))
        runs.set(id, get("repos/" + repo + "/actions/runs/" + id));
      const run = runs.get(id);
      if (
        run.workflow_id !== workflowId ||
        run.head_repository?.full_name !== repo ||
        run.head_branch !== e.GITHUB_REF_NAME ||
        run.event !== "workflow_dispatch" ||
        run.status !== "completed"
      )
        continue;
      const directory = mkdtempSync(join(tmpdir(), "staged-receipt-"));
      try {
        gh(
          "run",
          "download",
          String(id),
          "--repo",
          repo,
          "--name",
          artifact.name,
          "--dir",
          directory,
        );
        const { readFileSync } = await import("node:fs");
        const r = validateReceipt(
          JSON.parse(readFileSync(join(directory, "receipt.json"), "utf8")),
          repo,
          id,
        );
        if (seen.has(r.releaseId)) continue;
        seen.add(r.releaseId);
        const status = await finalizeReceipt(
          r,
          api,
          query,
          e.DRY_RUN !== "false",
        );
        appendFileSync(
          e.GITHUB_STEP_SUMMARY,
          "- " + r.tag + ": " + status + "\n",
        );
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    } catch (error) {
      failed = true;
      console.error("Receipt " + artifact.id + ": " + error.message);
    }
  }
  if (!seen.size)
    appendFileSync(
      e.GITHUB_STEP_SUMMARY,
      "No eligible staged release receipts.\n",
    );
  if (failed) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main();
