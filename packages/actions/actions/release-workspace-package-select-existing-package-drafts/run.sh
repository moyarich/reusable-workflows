set -euo pipefail
[[ "$COMMIT" == false ]] || { echo '::error::Draft selection does not prepare or commit versions.'; exit 1; }
gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/releases?per_page=100" > "$RUNNER_TEMP/package-releases.json"
node --input-type=module <<'NODE'
import { readFileSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const { findCanonicalRelease } = await import((await import("node:child_process")).execFileSync("node", [process.env.WORKSPACE_TOOLS_RESOLVE, "release-finalize/find-canonical-release"], { encoding: "utf8" }).trim());
const { releaseIdentity } = await import((await import("node:child_process")).execFileSync("node", [process.env.WORKSPACE_TOOLS_RESOLVE, "release-identity/release-identity"], { encoding: "utf8" }).trim());
const e = process.env;
const packages = JSON.parse(e.DISCOVERED).included;
if (!Array.isArray(packages)) throw Error('Invalid package inventory');
const releases = JSON.parse(readFileSync(e.RUNNER_TEMP + '/package-releases.json', 'utf8')).flat();
const selected = [];
for (const p of packages) {
  if (e.SELECTOR !== 'all' && e.SELECTOR !== p.directory && e.SELECTOR !== p.name) continue;
  const manifest = JSON.parse(readFileSync(p.directory + '/package.json', 'utf8'));
  if (manifest.name !== p.name || manifest.private) throw Error('Package identity changed: ' + p.name);
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(manifest.version)) throw Error('Invalid manifest version: ' + p.name);
  const identity = releaseIdentity({ directory: p.directory, manifest }, manifest.version, 'package-name');
  const tag = identity.tagName;
  const release = findCanonicalRelease(releases, tag);
  if (!release?.draft || (release.body || "").includes("<!-- release-publication:v1 ")) continue;
  if (!Number.isSafeInteger(release.id) || release.id <= 0) throw Error('Invalid draft identity: ' + tag);
  let targetSha = e.GITHUB_SHA;
  const git = (args) => execFileSync('git', args, {encoding:'utf8'}).trim();
  const tagRef = 'refs/tags/' + tag;
  // Distinguish a missing tag from an invalid or unresolvable existing tag.
  if (git(['for-each-ref', '--format=%(refname)', tagRef]).split('\n').includes(tagRef)) {
    targetSha = git(['rev-parse', '--verify', tagRef + '^{commit}']);
    const taggedManifest = JSON.parse(git(['show', targetSha + ':' + p.directory + '/package.json']));
    if (taggedManifest.name !== p.name || taggedManifest.version !== manifest.version || taggedManifest.private) {
      throw Error('Tagged package identity does not match selected draft: ' + tag);
    }
    console.log('Resuming package preparation from existing tag ' + tag + ' at ' + targetSha);
  }
  if (release.target_commitish !== e.GITHUB_REF_NAME && release.target_commitish !== targetSha) throw Error('Draft targets another branch or revision: ' + tag);
  selected.push({ name: p.name, directory: p.directory, version: manifest.version, major: Number(manifest.version.split('.')[0]), releaseId: String(release.id), releaseTag: tag, releaseName: identity.releaseName, targetSha });
}
if (!selected.length) console.log('No eligible prepared drafts.');
const sha = execFileSync('git', ['rev-parse', 'HEAD'], {encoding:'utf8'}).trim();
appendFileSync(e.GITHUB_OUTPUT, 'matrix=' + JSON.stringify({include:selected}) + '\ncount=' + selected.length + '\ntarget-sha=' + sha + '\n');
NODE
