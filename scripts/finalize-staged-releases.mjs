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
import {
  artifactName,
  verifyArtifact,
  verifyNpmZip,
} from "./release-artifact.mjs";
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
async function verifyReleasePublication(
  release,
  info,
  api,
  query,
  report,
  progress,
) {
  progress("Validate publication metadata");
  validatePublication(info, release);
  progress("Verify canonical Git tag " + info.tag + " at " + info.commit);
  const actualCommit = await api.commit(info.tag);
  progress(
    "Git tag commit: expected " + info.commit + "; resolved " + actualCommit,
  );
  if (actualCommit !== info.commit) throw Error("Canonical tag changed");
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
  progress(
    "Canonical archive located: " +
      assetName +
      " (asset #" +
      assets[0].id +
      "; size " +
      (assets[0].size ?? "unknown") +
      " bytes; digest " +
      assets[0].digest +
      ")",
  );
  const results = await Promise.all(
    info.targets.map(async (target) => {
      report(
        target,
        "checking version availability (" +
          (target.required === false ? "optional" : "required") +
          ")",
      );
      try {
        progress(
          "Query " +
            target.alias +
            ": " +
            new URL(target.url).origin +
            " — " +
            info.package +
            "@" +
            info.version +
            " (" +
            (target.query?.type ?? "npm") +
            ")",
        );
        const result = await query(info, target, null);
        report(target, result ? "version available" : "version not available");
        return { target, result };
      } catch (error) {
        report(target, "blocked: " + error.message);
        return { target, error };
      }
    }),
  );
  const required = results.filter(({ target }) => target.required !== false);
  if (required.some(({ error }) => error))
    throw required.find(({ error }) => error).error;
  if (required.some(({ result }) => !result)) {
    progress(
      "Required registry version missing: " +
        required
          .filter(({ result }) => !result)
          .map(({ target }) => target.alias)
          .join(", ") +
        "; keep draft and skip archive download",
    );
    return null;
  }
  progress("Download and verify canonical archive: " + assetName);
  const archive = await api.archive(assets[0], info);
  progress("Canonical archive digest and manifest verified");
  for (const row of results.filter(({ result }) => result)) {
    try {
      report(
        row.target,
        "verifying " +
          ((info.artifactType ?? "npm") === "npm"
            ? "archive checksum"
            : "published version"),
      );
      if ((info.artifactType ?? "npm") === "npm" && row.result !== true) {
        const dist =
          Array.isArray(row.result) && row.result.length === 1
            ? row.result[0]
            : row.result;
        const safeDigest = (value) =>
          typeof value === "string" &&
          /^(?:[a-f0-9]{40}|sha512-[A-Za-z0-9+/=]+)$/.test(value)
            ? value
            : "missing or unsupported";
        const field = dist?.integrity ? "integrity" : "shasum";
        progress(
          row.target.alias +
            " " +
            field +
            ": expected " +
            safeDigest(
              field === "integrity" ? archive.integrity : archive.sha1,
            ) +
            "; registry returned " +
            safeDigest(dist?.[field]),
        );
      }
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
  return assets[0];
}

export async function finalizeRelease(
  release,
  api,
  query,
  dryRun,
  report = () => {},
  progress = () => {},
) {
  const info = readPublication(release.body);
  if (!release.draft || !info) return "skipped";
  const asset = await verifyReleasePublication(
    release,
    info,
    api,
    query,
    report,
    progress,
  );
  if (!asset) return "awaiting registry publication";
  progress("Recheck release identity and canonical tag before publication");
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
    !current.assets.some((a) => a.id === asset.id && a.digest === asset.digest)
  )
    throw Error("Release identity or archive changed");
  if ((await api.commit(info.tag)) !== info.commit)
    throw Error("Canonical tag changed");
  if (dryRun) {
    progress("Dry run: all required checks passed; no release changes made");
    return "ready (preview)";
  }
  progress("Publish GitHub release #" + release.id + " using " + info.tag);
  await api.publish(release.id, info.tag);
  progress("GitHub publication confirmed");
  return "published";
}
function assertUniqueDraft(release, releases) {
  const collisions = releases.filter(
    (other) => other.id !== release.id && other.tag_name === release.tag_name,
  );
  if (collisions.some((other) => !other.draft))
    throw Error(
      "Canonical tag already has a published GitHub release" +
        (release.assets.length ? "" : "; draft has no attached archives"),
    );
  if (collisions.length) throw Error("Multiple drafts claim the canonical tag");
}

function assetIdentity(assets) {
  return JSON.stringify(
    assets.map(({ id, name, digest, size, state }) => [
      id,
      name,
      digest,
      size,
      state,
    ]),
  );
}

export async function backfillRelease({
  release,
  releases,
  packagePattern,
  targets,
  api,
  query,
  dryRun,
  report = () => {},
  progress = () => {},
}) {
  if (!release.draft) return "skipped — already published";
  const tag = release.tag_name;
  const separator = tag.lastIndexOf("@");
  const name = tag.slice(0, separator);
  if (separator < 1 || !packagePattern.test(name))
    return "skipped — outside the configured package scope";
  const version = tag.slice(separator + 1);
  const body = release.body ?? "";
  const existing = readPublication(body);
  if (existing) {
    validatePublication(existing, release);
    if (
      existing.tag !== tag ||
      existing.package !== name ||
      existing.version !== version
    )
      throw Error(
        "Existing publication metadata differs from the draft identity",
      );
    return "skipped — publication metadata already present";
  }
  if (body.includes("<!-- release-publication:v1"))
    throw Error("Malformed publication metadata");
  assertUniqueDraft(release, releases);

  if (!(await api.tagExists(tag))) throw Error("Canonical Git tag is missing");
  if (!release.assets.length)
    throw Error("Draft has no attached archives to verify");
  if (release.immutable) throw Error("Draft is immutable");

  const info = {
    schemaVersion: 1,
    tag,
    commit: await api.commit(tag),
    package: name,
    version,
    targets,
  };
  const missing = [];
  const asset = await verifyReleasePublication(
    release,
    info,
    {
      ...api,
      archive: (asset, info) => api.archive(asset, info, release.assets),
    },
    query,
    (target, status) => {
      if (target.required !== false && status === "version not available")
        missing.push(target.alias);
      report(target, status);
    },
    progress,
  );
  if (!asset)
    return (
      "blocked — version absent from required registries: " +
      missing.sort().join(", ")
    );
  if (dryRun) return "verified (preview)";

  const currentReleases = await api.listReleases();
  const current = currentReleases.find(
    (candidate) => candidate.id === release.id,
  );
  if (
    !current?.draft ||
    current.immutable ||
    current.tag_name !== tag ||
    current.body !== release.body ||
    assetIdentity(current.assets) !== assetIdentity(release.assets)
  )
    throw Error("Draft changed during verification");
  assertUniqueDraft(current, currentReleases);
  if (!(await api.tagExists(tag)) || (await api.commit(tag)) !== info.commit)
    throw Error("Canonical tag changed during verification");
  const updatedBody = writePublication(body, info);
  const updated = await api.updateBody(release.id, updatedBody);
  if (
    updated.id !== release.id ||
    !updated.draft ||
    updated.tag_name !== tag ||
    updated.body !== updatedBody ||
    assetIdentity(updated.assets) !== assetIdentity(release.assets)
  )
    throw Error("Unexpected release state after writing metadata");
  return "updated — publication metadata recorded";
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
  const paginatedReleases = () =>
    JSON.parse(
      gh(
        "api",
        "--paginate",
        "--slurp",
        "repos/" + repo + "/releases?per_page=100",
      ),
    ).flat();
  const api = {
    listReleases: paginatedReleases,
    updateBody: (id, body) =>
      JSON.parse(
        gh(
          "api",
          "--method",
          "PATCH",
          "repos/" + repo + "/releases/" + id,
          "-f",
          "body=" + body,
        ),
      ),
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
    archive: (asset, info, companionAssets) => {
      const dir = mkdtempSync(join(tmpdir(), "release-archive-"));
      try {
        const download = (asset) =>
          execFileSync(
            "gh",
            [
              "api",
              "-H",
              "Accept: application/octet-stream",
              "repos/" + repo + "/releases/assets/" + asset.id,
            ],
            { maxBuffer: 128 * 1024 * 1024 },
          );
        const file = join(dir, "package.tgz");
        const bytes = download(asset);
        writeFileSync(file, bytes);
        const digest =
          "sha256:" + createHash("sha256").update(bytes).digest("hex");
        console.log(
          "  Archive #" +
            asset.id +
            ": downloaded " +
            bytes.length +
            " bytes; expected " +
            asset.digest +
            "; calculated " +
            digest,
        );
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
        if (companionAssets) {
          const companions = companionAssets.filter(
            (other) => other.id !== asset.id,
          );
          if (companions.length > 1) throw Error("Ambiguous companion archive");
          for (const companion of companions) {
            if (
              companion.state !== "uploaded" ||
              companion.name !== asset.name.replace(/\.tgz$/, ".zip")
            )
              throw Error("Cannot verify companion asset: " + companion.name);
            const zip = download(companion);
            const zipDigest =
              "sha256:" + createHash("sha256").update(zip).digest("hex");
            if (zip.length !== companion.size || zipDigest !== companion.digest)
              throw Error("Companion ZIP digest or size mismatch");
            const zipPath = join(dir, "package.zip");
            writeFileSync(zipPath, zip);
            verifyNpmZip(file, zipPath);
          }
        }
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
  console.log(
    "Discover GitHub releases in " +
      repo +
      " (" +
      (e.DRY_RUN === "false" ? "live" : "dry run") +
      ")",
  );
  const releases = api.listReleases();
  if (e.BACKFILL_PACKAGE_PATTERN) {
    const targets = JSON.parse(e.BACKFILL_TARGETS || "[]");
    if (
      !Array.isArray(targets) ||
      !targets.some((target) => target.required !== false)
    )
      throw Error("Backfill requires explicit required registry targets");
    const packagePattern = new RegExp(
      "^(?:" + e.BACKFILL_PACKAGE_PATTERN + ")$",
    );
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
          report: (target, outcome) =>
            registryRows.push("  - " + target.alias + ": " + outcome),
          progress: (message) => console.log("  " + message),
        });
      } catch (error) {
        status = "blocked — " + error.message;
      }
      const tag = String(release.tag_name).replace(/[\r\n]/g, " ");
      summary.push(
        "- " + tag + " (#" + release.id + "): " + status,
        ...registryRows,
      );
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
  summary(
    "Found " +
      releases.length +
      " releases: " +
      releases.filter((r) => !r.draft).length +
      " published; " +
      drafts.length +
      " drafts in scope.",
  );
  const counts = new Map();
  for (const release of drafts) {
    const display = String(
      release.name || release.tag_name || "Unnamed release",
    ).replace(/[\r\n]/g, " ");
    const rows = new Map();
    let label = display;
    console.log(
      "Inspect release #" +
        release.id +
        ": " +
        display +
        " (" +
        release.assets.length +
        " assets)",
    );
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
            " (" +
            display +
            "): skipped — " +
            (duplicate
              ? "version already published (duplicate draft)"
              : "no publication metadata; " +
                release.assets.length +
                " assets; registry destinations unknown; no registry query performed"),
        );
        continue;
      }
      eligible++;
      label = info.package + "@" + info.version;
      console.log(
        "Staged release: " +
          label +
          " (#" +
          release.id +
          "); canonical tag " +
          info.tag +
          "; required registries " +
          info.targets
            .filter((t) => t.required !== false)
            .map((t) => t.alias)
            .join(", "),
      );
      const status = await finalizeRelease(
        release,
        api,
        query,
        e.DRY_RUN !== "false",
        (target, status) => {
          rows.set(target.alias, status);
          console.log("  [" + target.alias + "] " + status);
        },
        (message) => console.log("  " + message),
      );
      counts.set(status, (counts.get(status) ?? 0) + 1);
      summary(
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
      counts.set("blocked", (counts.get("blocked") ?? 0) + 1);
      console.error("Release " + release.id + ": " + error.message);
      summary(
        "- " +
          label +
          " (#" +
          release.id +
          "): blocked — " +
          error.message +
          "\n" +
          [...rows]
            .map(([alias, value]) => "  - " + alias + ": " + value)
            .join("\n"),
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
  for (const [status, count] of counts) summary("- " + status + ": " + count);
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
