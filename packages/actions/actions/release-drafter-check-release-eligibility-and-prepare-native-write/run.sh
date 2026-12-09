set -euo pipefail

# A path-scoped PR can touch only tests or release bookkeeping.
# Compare the actual package tree against its last published tag.
# Keep explicit release requests, first releases, root targets, and
# custom include-path scopes unchanged.
if [ "$AUTO_DRAFT" = "true" ] && [ -n "$PREVIOUS_TAG" ] && [ -n "$TARGET_PATH" ] && [ "$TARGET_PATH" != "." ] && [ "$INCLUDE_PATHS" = "[]" ] && [ -z "$SEED_BODY_BASE64" ]; then
  HAS_PACKAGE_CHANGES="$(node --input-type=module <<'NODE'
import { execFileSync } from "node:child_process";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
const dir = process.env.TARGET_PATH.replace(/\/$/, "");
const tag = process.env.PREVIOUS_TAG;
const files = git("diff", "--no-renames", "--name-only", "-z", tag, "HEAD", "--", dir)
  .split("\0").filter(Boolean);
const changed = files.some((file) => {
  const local = file.slice(dir.length + 1);
  if (local === "package.json") {
    const before = JSON.parse(git("show", tag + ":" + file));
    const after = JSON.parse(git("show", "HEAD:" + file));
    const normalize = (value) => {
      if (Array.isArray(value)) return value.map(normalize);
      if (value && typeof value === "object") return Object.fromEntries(
        Object.keys(value).sort().map(key => [key, normalize(value[key])]));
      return value;
    };
    for (const key of ["version", "devDependencies"]) {
      delete before[key];
      delete after[key];
    }
    // npm treats an omitted private flag as false. Making the
    // default explicit does not change the published package.
    if (before.private === false) delete before.private;
    if (after.private === false) delete after.private;
    return JSON.stringify(normalize(before)) !== JSON.stringify(normalize(after));
  }
  if (/^(?:CHANGELOG\.md|package-lock\.json)$/i.test(local)) return false;
  if (/(?:^|\/)(?:tests?|__tests__|__mocks__|__snapshots__)(?:\/|$)/.test(local)) return false;
  if (/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(local)) return false;
  return true;
});
process.stdout.write(String(changed));
NODE
  )"
  if [ "$HAS_PACKAGE_CHANGES" = "false" ]; then
    echo "No release-relevant package changes since $PREVIOUS_TAG."
    echo "eligible=false" >> "$GITHUB_OUTPUT"
    echo "url=$EXISTING_URL" >> "$GITHUB_OUTPUT"
    exit 0
  fi
fi

# The shared template marks each included merged PR. Do not create
# empty follow-up drafts for packages without eligible changes.
if [ "$AUTO_DRAFT" = "true" ] && [ -n "$PREVIOUS_TAG" ] && [ -z "$EXISTING_ID" ] && ! grep -Eq '<!-- release-draft-sync:pr=[0-9]+ -->' <<< "$NATIVE_BODY"; then
  echo "eligible=false" >> "$GITHUB_OUTPUT"
  echo "url=" >> "$GITHUB_OUTPUT"
  exit 0
fi

# Native v7.11.0 picks the first draft matching tag-prefix, not
# the requested tag. Narrow its write configuration to the complete
# tag and fail closed if another draft could match that prefix.
# Keep the published-release baseline from the discovery pass.
RELEASES_FILE="$RUNNER_TEMP/native-write-releases.json"
gh api --paginate --slurp "repos/$GH_REPO/releases?per_page=100" > "$RELEASES_FILE"
export RELEASES_FILE
node --input-type=module <<'NODE'
const { selectCanonicalRelease } = await import((await import("node:child_process")).execFileSync("node", [process.env.WORKSPACE_TOOLS_RESOLVE, "release-finalize/find-canonical-release"], { encoding: "utf8" }).trim());
const { writeReleaseMarker } = await import((await import("node:child_process")).execFileSync("node", [process.env.WORKSPACE_TOOLS_RESOLVE, "release-identity/release-marker"], { encoding: "utf8" }).trim());
const { readPublication } = await import((await import("node:child_process")).execFileSync("node", [process.env.WORKSPACE_TOOLS_RESOLVE, "release/finalize-staged-releases"], { encoding: "utf8" }).trim());
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const e = process.env;
const releases = JSON.parse(readFileSync(e.RELEASES_FILE, "utf8")).flat();
const tag = e.RELEASE_TAG;
if (!tag || !e.RELEASE_VERSION || !e.RELEASE_NAME) throw Error("Missing release identity");
const selection = selectCanonicalRelease(releases, tag);
if (selection.action === "skipped") {
  appendFileSync(e.GITHUB_OUTPUT, "eligible=false\nreason=already published\n");
  process.exit(0);
}
const existing = selection.release;
if (existing && readPublication(existing.body)?.tag === tag) {
  appendFileSync(e.GITHUB_OUTPUT, "eligible=false\nreason=already staged\n");
  process.exit(0);
}
if (String(existing?.id ?? "") !== e.EXISTING_ID)
  throw Error("Draft identity changed during reconciliation; rerun");
if (existing && (existing.body ?? "").trimEnd() !== readFileSync(e.EXISTING_BODY_FILE, "utf8").trimEnd())
  throw Error("Draft notes changed during reconciliation; rerun");
const body = writeReleaseMarker(readFileSync(e.BODY_FILE, "utf8"), {
  package: e.PACKAGE_NAME || e.TARGET_KEY,
  version: e.RELEASE_VERSION,
  tag,
  target: e.TARGET_KEY,
  "seed-sha": e.SEED_SHA,
});
writeFileSync(e.BODY_FILE, body + "\n");
// The native renderer expands version variables in its second pass.
// Fail closed on literal reserved tokens rather than altering curated notes.
const reserved = /\$(?:RESOLVED_(?:VERSION(?:_MAJOR|_MINOR|_PATCH|_PRERELEASE)?|TAG)|NEXT_(?:MAJOR|MINOR|PATCH|PRERELEASE)_VERSION(?:_MAJOR|_MINOR|_PATCH|_PRERELEASE)?)(?![A-Z_])/;
if (reserved.test(body)) throw Error("Curated notes contain a literal Release Drafter version token");
let nonce = "MOYA_LITERAL_DOLLAR";
while (body.includes(nonce)) nonce += "_";
const config = {
  "tag-prefix": tag,
  "tag-template": tag,
  "name-template": e.RELEASE_NAME,
  template: body.replace(/\$(?=[A-Z_])/g, nonce),
  replacers: [{ search: nonce, replace: "$$" }],
  prerelease: existing?.prerelease ?? false,
  latest: false
};
writeFileSync(".github/release-drafter-write.json", JSON.stringify(config));
const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
appendFileSync(e.GITHUB_OUTPUT, "eligible=true\nhead=" + head + "\n");
NODE
