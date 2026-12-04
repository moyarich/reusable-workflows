import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { artifactName, verifyArtifact } from "./release-artifact.mjs";
import { verifyExtensionPublication } from "./verify-extension-publication.mjs";

const marker = /<!-- release-publication:v1 ([A-Za-z0-9+/=]+) -->/g;
export function readPublication(body = "") {
  const matches = [...(body ?? "").matchAll(marker)];
  if (matches.length > 1) throw Error("Duplicate publication metadata");
  if (!matches.length) return null;
  return JSON.parse(Buffer.from(matches[0][1], "base64").toString("utf8"));
}
export function writePublication(body, info) {
  const prior = readPublication(body);
  if (prior && JSON.stringify(prior) !== JSON.stringify(info))
    throw Error("Publication metadata differs; reconcile explicitly");
  if (prior) return body;
  return (
    body +
    "\n\n<!-- release-publication:v1 " +
    Buffer.from(JSON.stringify(info)).toString("base64") +
    " -->\n"
  );
}
export function validatePublication(info, release) {
  const type = info.artifactType ?? "npm";
  artifactName({
    type,
    name: info.package,
    version: info.version,
    variant: info.variant,
  });
  if (
    info.schemaVersion !== 1 ||
    (release.draft !== true && release.tag_name !== info.tag) ||
    !/^[a-f0-9]{40}$/.test(info.commit) ||
    !/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(info.package) ||
    !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(
      info.version,
    ) ||
    !(type === "npm"
      ? [info.package + "@" + info.version, "v" + info.version].includes(
          info.tag,
        )
      : info.tag === "v" + info.version ||
        info.tag.endsWith("@" + info.version)) ||
    !Array.isArray(info.targets) ||
    !info.targets.length
  )
    throw Error("Invalid release publication metadata");
  const aliases = new Set();
  for (const t of info.targets) {
    const url = new URL(t.url);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(t.alias) ||
      aliases.has(t.alias) ||
      (t.required !== undefined && typeof t.required !== "boolean") ||
      (type === "npm" &&
        (!["npm-token", "github-token", "custom-registry-token"].includes(
          t.tokenSource,
        ) ||
          (t.query?.type ?? "npm") !== "npm" ||
          (t.tokenSource === "github-token" &&
            url.origin !== "https://npm.pkg.github.com") ||
          (t.tokenSource === "npm-token" &&
            url.origin !== "https://registry.npmjs.org"))) ||
      (type === "vscode" &&
        !["openvsx", "marketplace"].includes(t.query?.type)) ||
      (type === "browser" && !["chrome", "firefox"].includes(t.query?.type))
    )
      throw Error("Invalid publication registry configuration");
    aliases.add(t.alias);
  }
  return info;
}
export async function finalizeRelease(
  release,
  api,
  query,
  dryRun,
  report = () => {},
) {
  const info = readPublication(release.body);
  if (!release.draft || !info) return "skipped";
  validatePublication(info, release);
  if ((await api.commit(info.tag)) !== info.commit)
    throw Error("Canonical tag changed");
  const assetName = artifactName({
    type: info.artifactType ?? "npm",
    name: info.package,
    version: info.version,
    variant: info.variant,
  });
  const assets = release.assets.filter(
    (a) => a.name === assetName && a.state === "uploaded",
  );
  if (assets.length !== 1)
    throw Error("Expected exactly one canonical release archive");
  if (release.tag_name !== info.tag && (await api.tagExists(release.tag_name)))
    throw Error("Draft refers to a different existing Git tag");
  const results = await Promise.all(
    info.targets.map(async (target) => {
      try {
        const result = await query(info, target, null);
        return { target, result };
      } catch (error) {
        return { target, error };
      }
    }),
  );
  for (const row of results)
    report(
      row.target,
      row.error
        ? "blocked: " + row.error.message
        : row.result
          ? "available"
          : "pending",
    );
  const required = results.filter(({ target }) => target.required !== false);
  if (required.some(({ error }) => error))
    throw required.find(({ error }) => error).error;
  if (required.some(({ result }) => !result))
    return "awaiting registry publication";
  const archive = await api.archive(assets[0], info);
  for (const row of results.filter(({ result }) => result)) {
    try {
      const verified =
        row.result === true ||
        verifyRegistryDist(row.result, archive, row.target.alias);
      if (!verified)
        throw Error("Registry verification failed: " + row.target.alias);
      report(
        row.target,
        (info.artifactType ?? "npm") === "npm"
          ? "checksum verified"
          : "version verified",
      );
    } catch (error) {
      report(row.target, "blocked: " + error.message);
      if (row.target.required !== false) throw error;
    }
  }
  const current = await api.release(release.id);
  if (!current.draft) {
    if (current.id !== release.id || current.tag_name !== info.tag)
      throw Error("Published release identity changed");
    return "already published";
  }
  if (
    current.id !== release.id ||
    current.tag_name !== release.tag_name ||
    current.name !== release.name ||
    JSON.stringify(readPublication(current.body)) !== JSON.stringify(info) ||
    !current.assets.some(
      (a) => a.id === assets[0].id && a.digest === assets[0].digest,
    )
  )
    throw Error("Release identity or archive changed");
  if ((await api.commit(info.tag)) !== info.commit)
    throw Error("Canonical tag changed");
  if (dryRun) return "ready (preview)";
  await api.publish(release.id, info.tag);
  return "published";
}
/** Verify npm view dist metadata, which may be wrapped in a singleton array. */
export function verifyRegistryDist(dist, archive, alias) {
  if (Array.isArray(dist)) {
    if (dist.length !== 1) throw Error("Ambiguous registry response: " + alias);
    dist = dist[0];
  }
  if (
    !dist ||
    typeof dist !== "object" ||
    Array.isArray(dist) ||
    (dist.integrity
      ? typeof dist.integrity !== "string" ||
        dist.integrity !== archive.integrity
      : typeof dist.shasum !== "string" ||
        !dist.shasum ||
        dist.shasum !== archive.sha1)
  )
    throw Error("Published artifact differs or checksum unavailable: " + alias);
  return true;
}

async function main() {
  const e = process.env,
    repo = e.GITHUB_REPOSITORY;
  const gh = (...args) =>
    execFileSync("gh", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  const get = (path) => JSON.parse(gh("api", path));
  const api = {
    release: (id) => get("repos/" + repo + "/releases/" + id),
    commit: (tag) =>
      get("repos/" + repo + "/commits/" + encodeURIComponent(tag)).sha,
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
      const result = JSON.parse(
        gh(
          "api",
          "--method",
          "PATCH",
          "repos/" + repo + "/releases/" + id,
          "-F",
          "draft=false",
          "-f",
          "tag_name=" + tag,
        ),
      );
      if (result.draft !== false || result.tag_name !== tag)
        throw Error("Release publication not confirmed");
    },
    archive: (asset, info) => {
      const dir = mkdtempSync(join(tmpdir(), "release-archive-"));
      try {
        const file = join(dir, "package.tgz");
        const bytes = execFileSync(
          "gh",
          [
            "api",
            "-H",
            "Accept: application/octet-stream",
            "repos/" + repo + "/releases/assets/" + asset.id,
          ],
          { maxBuffer: 128 * 1024 * 1024 },
        );
        writeFileSync(file, bytes);
        const digest =
          "sha256:" + createHash("sha256").update(bytes).digest("hex");
        if (asset.digest !== digest)
          throw Error("Release archive digest mismatch");
        verifyArtifact(
          file,
          {
            type: info.artifactType ?? "npm",
            name: info.package,
            version: info.version,
            variant: info.variant,
          },
          asset.digest,
        );
        return {
          sha1: createHash("sha1").update(bytes).digest("hex"),
          integrity:
            "sha512-" + createHash("sha512").update(bytes).digest("base64"),
        };
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  };
  if (process.argv[2] === "mark") {
    const release = api.release(e.RELEASE_ID);
    if (!release.draft || String(release.id) !== e.RELEASE_ID)
      throw Error("Release identity changed");
    const info = validatePublication(
      {
        schemaVersion: 1,
        tag: e.RELEASE_TAG,
        commit: e.RELEASE_COMMIT,
        package: e.PACKAGE_NAME,
        version: e.PACKAGE_VERSION,
        targets: JSON.parse(e.TARGETS),
        ...(e.ARTIFACT_TYPE && e.ARTIFACT_TYPE !== "npm"
          ? { artifactType: e.ARTIFACT_TYPE, variant: e.ARTIFACT_VARIANT ?? "" }
          : {}),
      },
      release,
    );
    if (api.commit(info.tag) !== info.commit)
      throw Error("Canonical tag changed");
    if (release.tag_name !== info.tag && api.tagExists(release.tag_name))
      throw Error("Draft refers to a different existing Git tag");
    const expectedAsset = artifactName({
      type: info.artifactType ?? "npm",
      name: info.package,
      version: info.version,
      variant: info.variant,
    });
    const assets = release.assets.filter(
      (a) => a.name === expectedAsset && a.state === "uploaded",
    );
    if (assets.length !== 1)
      throw Error("Expected exactly one canonical release archive");
    await api.archive(assets[0], info);
    const body = writePublication(release.body ?? "", info);
    if (body !== release.body)
      gh(
        "api",
        "--method",
        "PATCH",
        "repos/" + repo + "/releases/" + release.id,
        "-f",
        "body=" + body,
        "-F",
        "draft=true",
      );
    return;
  }
  const query = async (info, t, archive) => {
    if ((info.artifactType ?? "npm") !== "npm")
      return verifyExtensionPublication(info, t);
    if (t.tokenSource === "custom-registry-token" && e.CUSTOM_REGISTRY_TOKEN)
      throw Error(
        "Custom registry credentials require a trusted registry allowlist",
      );
    const directory = mkdtempSync(join(tmpdir(), "staged-registry-"));
    try {
      const url = new URL(t.url);
      const token = {
        "npm-token": e.NPM_TOKEN,
        "github-token": e.GH_TOKEN,
        "custom-registry-token": e.CUSTOM_REGISTRY_TOKEN,
      }[t.tokenSource];
      const npmrc = join(directory, ".npmrc");
      const scope = info.package.startsWith("@")
        ? info.package.split("/")[0] + ":registry=" + t.url + "\n"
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
      let dist;
      try {
        dist = JSON.parse(
          execFileSync(
            "npm",
            [
              "view",
              info.package + "@" + info.version,
              "dist",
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
          ),
        );
      } catch (error) {
        if (/E404|404 Not Found/.test(String(error.stderr))) return false;
        throw Error("Registry query failed: " + t.alias);
      }
      if (Array.isArray(dist) && dist.length === 0) return false;
      return archive ? verifyRegistryDist(dist, archive, t.alias) : dist;
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  };
  const releases = JSON.parse(
    gh(
      "api",
      "--paginate",
      "--slurp",
      "repos/" + repo + "/releases?per_page=100",
    ),
  ).flat();
  let failed = false;
  let eligible = 0;
  let skipped = 0;
  const drafts = releases.filter(
    (r) => r.draft && (!e.RELEASE_ID || String(r.id) === e.RELEASE_ID),
  );
  const summary = (line) => {
    console.log(line);
    appendFileSync(e.GITHUB_STEP_SUMMARY, line + "\n");
  };
  summary("## Staged release finalization");
  summary(
    "\nMode: " +
      (e.DRY_RUN === "false" ? "Publish verified releases" : "Preview only") +
      "\n",
  );
  for (const release of drafts) {
    try {
      const info = readPublication(release.body);
      if (!info) {
        skipped++;
        const duplicate = releases.some(
          (r) => !r.draft && r.tag_name === release.tag_name,
        );
        summary(
          "- Release #" +
            release.id +
            ": skipped — " +
            (duplicate
              ? "version already published (duplicate draft)"
              : "no publication metadata"),
        );
        continue;
      }
      eligible++;
      const label = info.package + "@" + info.version;
      const rows = new Map();
      const status = await finalizeRelease(
        release,
        api,
        query,
        e.DRY_RUN !== "false",
        (target, status) => rows.set(target.alias, status),
      );
      appendFileSync(
        e.GITHUB_STEP_SUMMARY,
        "- [" +
          label +
          "](" +
          release.html_url +
          "): " +
          status +
          "\n" +
          [...rows]
            .map(([alias, value]) => "  - " + alias + ": " + value + "\n")
            .join(""),
      );
    } catch (error) {
      failed = true;
      console.error("Release " + release.id + ": " + error.message);
      appendFileSync(
        e.GITHUB_STEP_SUMMARY,
        "- Release " + release.id + ": blocked — " + error.message + "\n",
      );
    }
  }
  summary(
    "\nDrafts inspected: " +
      drafts.length +
      "; staged releases: " +
      eligible +
      "; skipped: " +
      skipped +
      ".",
  );
  if (!eligible && !failed)
    summary("No staged releases require registry verification.");
  if (e.RELEASE_ID && !drafts.length) {
    const selected = releases.find((r) => String(r.id) === e.RELEASE_ID);
    if (!selected) {
      summary("Requested release ID not found.");
      failed = true;
    } else summary("Requested release is already published.");
  }
  if (failed) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main();
