set -euo pipefail
args=(--package "$SELECTOR" --version-mode "$MODE" --version-bump "$BUMP" --exact-version "$EXACT" --initial-version "$INITIAL" --manifest "$RUNNER_TEMP/prepared.json")
if [[ "$DRY_RUN" != true ]]; then args+=(--write); fi
node "$BIN/workspace-prepare-release.mjs" "${args[@]}"
git diff --check
resolved="$(node --input-type=module -e '
  import { readFileSync } from "node:fs";
  const { releaseIdentity } = await import((await import("node:child_process")).execFileSync("node", [process.env.WORKSPACE_TOOLS_RESOLVE, "release-identity/release-identity"], { encoding: "utf8" }).trim());
  const { packages } = JSON.parse(readFileSync(process.argv[1], "utf8"));
  console.log(JSON.stringify(packages.map((pkg) => {
    const identity = releaseIdentity({ directory: pkg.directory, manifest: pkg }, pkg.version, "package-name");
    return { ...pkg, major: Number(pkg.version.split(".")[0]), releaseTag: pkg.releaseTag || identity.tagName, releaseName: identity.releaseName };
  })));
' "$RUNNER_TEMP/prepared.json")"
[[ "$(jq length <<< "$resolved")" -gt 0 ]] || { echo "::error::No packages selected"; exit 1; }
echo "matrix=$(jq -cn --argjson packages "$resolved" '{include:$packages}')" >> "$GITHUB_OUTPUT"
echo "count=$(jq length <<< "$resolved")" >> "$GITHUB_OUTPUT"
if [[ "$DRY_RUN" != true ]] && [[ -n "$(git status --porcelain -- package.json package-lock.json packages apps)" ]]; then
  if [[ "$COMMIT" != true ]]; then
    echo "::error::Release has uncommitted version changes; enable commit-version-changes or use already committed package-json versions."
    exit 1
  fi
  git config user.name "github-actions[bot]"
  git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  git add -u -- package.json package-lock.json
  if [[ -d packages ]]; then git add -u -- packages; fi
  if [[ -d apps ]]; then git add -u -- apps; fi
  git commit -m "release: prepare selected workspace versions"
  git push origin "HEAD:refs/heads/$GITHUB_REF_NAME"
fi
echo "target-sha=$(git rev-parse HEAD)" >> "$GITHUB_OUTPUT"
{
  echo "## Release preparation"
  jq -r '.packages[] | "- " + .name + ": " + .currentVersion + " → " + .version' "$RUNNER_TEMP/prepared.json"
  echo
  echo "Mode: $MODE; dry-run: $DRY_RUN; commit: $COMMIT"
} >> "$GITHUB_STEP_SUMMARY"
