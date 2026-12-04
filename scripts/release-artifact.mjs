import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

export const artifactTypes = Object.freeze({
  npm: ".tgz",
  vscode: ".vsix",
  browser: ".zip",
});

export function artifactName({ type, name, version, variant = "" }) {
  if (!Object.hasOwn(artifactTypes, type))
    throw Error("Unsupported artifact type");
  if (!/^(?:@[a-z0-9._-]+\/)?[a-z0-9][a-z0-9._-]*$/i.test(name))
    throw Error("Invalid artifact identity");
  if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:[+-][a-z0-9.+-]+)?$/i.test(version))
    throw Error("Invalid artifact version");
  if (variant && !/^[a-z0-9][a-z0-9-]*$/.test(variant))
    throw Error("Invalid artifact variant");
  return (
    name.replace(/^@/, "").replace("/", "-") +
    "-" +
    version +
    (variant ? "-" + variant : "") +
    artifactTypes[type]
  );
}

export function planPublishedAssetBackfill(release, filename, digest) {
  if (!/^sha256:[a-f0-9]{64}$/.test(digest))
    throw Error("An independently recorded SHA-256 digest is required");
  if (release.draft !== false)
    throw Error("Published asset backfill requires a published release");
  const matches = (release.assets ?? []).filter(
    (asset) => asset.name === filename,
  );
  if (matches.length > 1) throw Error("Ambiguous canonical asset");
  if (matches.length === 1) {
    const asset = matches[0];
    if (asset.state !== "uploaded" || asset.digest !== digest)
      throw Error("Existing canonical asset differs; refusing replacement");
    return { action: "reuse", assetId: asset.id };
  }
  if (release.immutable !== false)
    throw Error("Release is immutable or mutability is unknown");
  return { action: "attach" };
}

export function verifyArtifact(file, identity, digest) {
  const actual =
    "sha256:" + createHash("sha256").update(readFileSync(file)).digest("hex");
  if (digest && actual !== digest)
    throw Error("Canonical artifact digest mismatch");
  const entry =
    identity.type === "npm"
      ? "package/package.json"
      : identity.type === "vscode"
        ? "extension/package.json"
        : "manifest.json";
  const bytes =
    identity.type === "npm"
      ? execFileSync("tar", ["-xOzf", file, entry])
      : execFileSync("unzip", ["-p", file, entry]);
  const manifest = JSON.parse(bytes.toString("utf8"));
  if (manifest.version !== identity.version)
    throw Error("Artifact version mismatch");
  if (identity.type === "npm" && manifest.name !== identity.name)
    throw Error("Artifact name mismatch");
  if (
    identity.type === "vscode" &&
    manifest.publisher + "." + manifest.name !== identity.name
  )
    throw Error("Extension identity mismatch");
  if (
    identity.type === "browser" &&
    (!manifest.manifest_version || typeof manifest.name !== "string")
  )
    throw Error("Invalid browser manifest");
  return actual;
}

if (
  process.argv[1] &&
  import.meta.url === new URL("file:" + process.argv[1]).href
) {
  const [command, type, name, version, variant, file, digest] =
    process.argv.slice(2);
  const identity = { type, name, version, variant };
  if (command === "name") console.log(artifactName(identity));
  else if (command === "verify") {
    artifactName(identity);
    console.log(verifyArtifact(file, identity, digest));
  } else throw Error("Unknown artifact command");
}
