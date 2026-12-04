import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

export function archiveChecksums(bytes: Buffer) {
  return {
    sha1: createHash("sha1").update(bytes).digest("hex"),
    integrity: "sha512-" + createHash("sha512").update(bytes).digest("base64"),
  };
}

export interface ArtifactIdentity {
  type: ArtifactType;
  name: string;
  version: string;
  variant?: string;
}

export interface ReleaseAsset {
  id: number;
  name: string;
  digest?: string | null;
  size?: number;
  state: string;
}

export const artifactTypes = Object.freeze({
  npm: ".tgz",
  vscode: ".vsix",
  browser: ".zip",
});

export type ArtifactType = keyof typeof artifactTypes;

export function artifactName({
  type,
  name,
  version,
  variant = "",
}: ArtifactIdentity) {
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

export function planPublishedAssetBackfill(
  release: { draft: boolean; assets?: ReleaseAsset[]; immutable?: boolean },
  filename: string,
  digest: string,
) {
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

export function verifyArtifact(
  file: string,
  identity: ArtifactIdentity,
  digest?: string,
) {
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

/** Compare the companion ZIP to the registry-verified npm package without extracting files. */
export function verifyNpmZip(tarball: string, zip: string) {
  try {
    execFileSync(
      "python3",
      [
        "-c",
        `
import sys
import tarfile
import zipfile

with tarfile.open(sys.argv[1], "r:gz") as tar, zipfile.ZipFile(sys.argv[2]) as archive:
    members = [entry for entry in tar if not entry.isdir()]
    zipped = [entry.filename for entry in archive.infolist() if not entry.is_dir()]
    if any(not entry.isfile() or not entry.name.startswith("package/") for entry in members):
        sys.exit(1)
    names = [entry.name.removeprefix("package/") for entry in members]
    if len(set(names)) != len(names) or sorted(names) != sorted(zipped):
        sys.exit(1)
    for entry, name in zip(members, names):
        if tar.extractfile(entry).read() != archive.read(name):
            sys.exit(1)
`,
        tarball,
        zip,
      ],
      { stdio: "pipe" },
    );
  } catch (error) {
    throw Error(
      "Companion ZIP contents could not be matched to the npm tarball",
      { cause: error },
    );
  }
}
