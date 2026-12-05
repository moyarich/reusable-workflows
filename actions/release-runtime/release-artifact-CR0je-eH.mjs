import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
// ../workspace-tools/dist/release-publication/release-artifact.js
function archiveChecksums(bytes) {
	return {
		sha1: createHash("sha1").update(bytes).digest("hex"),
		integrity: "sha512-" + createHash("sha512").update(bytes).digest("base64")
	};
}
var artifactTypes = Object.freeze({
	npm: ".tgz",
	vscode: ".vsix",
	browser: ".zip"
});
function artifactName({ type, name, version, variant = "" }) {
	if (!Object.hasOwn(artifactTypes, type)) throw Error("Unsupported artifact type");
	if (!/^(?:@[a-z0-9._-]+\/)?[a-z0-9][a-z0-9._-]*$/i.test(name)) throw Error("Invalid artifact identity");
	if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:[+-][a-z0-9.+-]+)?$/i.test(version)) throw Error("Invalid artifact version");
	if (variant && !/^[a-z0-9][a-z0-9-]*$/.test(variant)) throw Error("Invalid artifact variant");
	return name.replace(/^@/, "").replace("/", "-") + "-" + version + (variant ? "-" + variant : "") + artifactTypes[type];
}
function verifyArtifact(file, identity, digest) {
	const actual = "sha256:" + createHash("sha256").update(readFileSync(file)).digest("hex");
	if (digest && actual !== digest) throw Error("Canonical artifact digest mismatch");
	const entry = identity.type === "npm" ? "package/package.json" : identity.type === "vscode" ? "extension/package.json" : "manifest.json";
	const bytes = identity.type === "npm" ? execFileSync("tar", [
		"-xOzf",
		file,
		entry
	]) : execFileSync("unzip", [
		"-p",
		file,
		entry
	]);
	const manifest = JSON.parse(bytes.toString("utf8"));
	if (manifest.version !== identity.version) throw Error("Artifact version mismatch");
	if (identity.type === "npm" && manifest.name !== identity.name) throw Error("Artifact name mismatch");
	if (identity.type === "vscode" && manifest.publisher + "." + manifest.name !== identity.name) throw Error("Extension identity mismatch");
	if (identity.type === "browser" && (!manifest.manifest_version || typeof manifest.name !== "string")) throw Error("Invalid browser manifest");
	return actual;
}
/** Compare the companion ZIP to the registry-verified npm package without extracting files. */
function verifyNpmZip(tarball, zip) {
	try {
		execFileSync("python3", [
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
			zip
		], { stdio: "pipe" });
	} catch (error) {
		throw Error("Companion ZIP contents could not be matched to the npm tarball", { cause: error });
	}
}
export { verifyNpmZip as a, verifyArtifact as i, artifactName as n, artifactTypes as r, archiveChecksums as t };
