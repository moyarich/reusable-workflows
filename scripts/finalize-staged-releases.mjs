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

const marker = /<!-- release-publication:v1 ([A-Za-z0-9+/=]+) -->/g;
export function readPublication(body = "") {
  const matches = [...body.matchAll(marker)];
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
  if (
    info.schemaVersion !== 1 ||
    info.tag !== release.tag_name ||
    !/^[a-f0-9]{40}$/.test(info.commit) ||
    !/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(info.package) ||
    !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(
      info.version,
    ) ||
    ![info.package + "@" + info.version, "v" + info.version].includes(
      info.tag,
    ) ||
    !Array.isArray(info.targets) ||
    !info.targets.length ||
    !info.targets.some((t) => t.publishGithubRelease === true)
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
      !["npm-token", "github-token", "custom-registry-token"].includes(
        t.tokenSource,
      ) ||
      (t.query?.type ?? "npm") !== "npm" ||
      (t.tokenSource === "github-token" &&
        url.origin !== "https://npm.pkg.github.com") ||
      (t.tokenSource === "npm-token" &&
        url.origin !== "https://registry.npmjs.org")
    )
      throw Error("Invalid publication registry configuration");
    aliases.add(t.alias);
  }
  return info;
}
export async function finalizeRelease(release, api, query, dryRun) {
  const info = readPublication(release.body);
  if (!release.draft || !info) return "skipped";
  validatePublication(info, release);
  if ((await api.commit(info.tag)) !== info.commit)
    throw Error("Canonical tag changed");
  const assetName =
    info.package.replace(/^@/, "").replace("/", "-") +
    "-" +
    info.version +
    ".tgz";
  const assets = release.assets.filter(
    (a) => a.name === assetName && a.state === "uploaded",
  );
  if (assets.length !== 1)
    throw Error("Expected exactly one canonical npm archive");
  const archive = await api.archive(assets[0], info);
  const checks = await Promise.all(
    info.targets.map((t) => query(info, t, archive)),
  );
  if (!checks.every(Boolean)) return "awaiting registry publication";
  const current = await api.release(release.id);
  if (!current.draft) return "already published";
  if (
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
  await api.publish(release.id);
  return "published";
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
        const manifest = JSON.parse(
          execFileSync("tar", ["-xOzf", file, "package/package.json"], {
            encoding: "utf8",
          }),
        );
        if (manifest.name !== info.package || manifest.version !== info.version)
          throw Error("Archive identity mismatch");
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
    if (!release.draft || release.tag_name !== e.RELEASE_TAG)
      throw Error("Release identity changed");
    const info = validatePublication(
      {
        schemaVersion: 1,
        tag: e.RELEASE_TAG,
        commit: e.RELEASE_COMMIT,
        package: e.PACKAGE_NAME,
        version: e.PACKAGE_VERSION,
        targets: JSON.parse(e.TARGETS),
      },
      release,
    );
    if (api.commit(info.tag) !== info.commit)
      throw Error("Canonical tag changed");
    const body = writePublication(release.body ?? "", info);
    if (body !== release.body)
      gh(
        "api",
        "--method",
        "PATCH",
        "repos/" + repo + "/releases/" + release.id,
        "-f",
        "body=" + body,
      );
    return;
  }
  const query = (info, t, archive) => {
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
      if (
        !dist ||
        (dist.integrity
          ? dist.integrity !== archive.integrity
          : dist.shasum !== archive.sha1)
      )
        throw Error(
          "Published artifact differs or checksum unavailable: " + t.alias,
        );
      return true;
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
  for (const release of releases.filter(
    (r) => r.draft && (!e.RELEASE_ID || String(r.id) === e.RELEASE_ID),
  )) {
    try {
      const status = await finalizeRelease(
        release,
        api,
        query,
        e.DRY_RUN !== "false",
      );
      appendFileSync(
        e.GITHUB_STEP_SUMMARY,
        "- " + release.tag_name + ": " + status + "\n",
      );
    } catch (error) {
      failed = true;
      console.error(release.tag_name + ": " + error.message);
    }
  }
  if (failed) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main();
