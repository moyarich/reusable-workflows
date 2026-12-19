set -euo pipefail

ARTIFACT_DIRECTORY="$RUNNER_TEMP/npm-package-artifacts"
mkdir -p "$ARTIFACT_DIRECTORY"

ARTIFACT_SOURCE="canonical-tag"
if [ -z "$RELEASE_COMMIT" ]; then
  echo "::error::Cannot resolve the canonical Git tag commit for $RELEASE_TAG."
  exit 1
fi

EXPECTED_NAME="$(workspace-tools release-artifact name npm "$PACKAGE_NAME" "$PACKAGE_VERSION" "")"
RELEASE="{}"
if [ -n "$RELEASE_ID" ]; then RELEASE="$(gh api "repos/$GITHUB_REPOSITORY/releases/$RELEASE_ID")"; fi
ASSETS="$(jq -c --arg name "$EXPECTED_NAME" '[.assets[]? | select(.name == $name)]' <<< "$RELEASE")"
if [ "$(jq length <<< "$ASSETS")" -gt 1 ]; then
  echo "::error::Ambiguous canonical release archive"; exit 1
fi
if [ "$(jq length <<< "$ASSETS")" -eq 1 ]; then
  ASSET_ID="$(jq -er '.[0] | select(.state == "uploaded") | .id' <<< "$ASSETS")"
  EXPECTED_DIGEST="$(jq -er '.[0].digest | select(test("^sha256:[a-f0-9]{64}$"))' <<< "$ASSETS")"
  ARTIFACT_PATH="$ARTIFACT_DIRECTORY/$EXPECTED_NAME"
  gh api -H "Accept: application/octet-stream" "repos/$GITHUB_REPOSITORY/releases/assets/$ASSET_ID" > "$ARTIFACT_PATH"
  workspace-tools release-artifact verify npm "$PACKAGE_NAME" "$PACKAGE_VERSION" "" "$ARTIFACT_PATH" "$EXPECTED_DIGEST" >/dev/null
  {
    echo "source=release-asset"
    echo "path=$ARTIFACT_PATH"
    echo "filename=$EXPECTED_NAME"
    echo "sha1=$(shasum -a 1 "$ARTIFACT_PATH" | awk '{print $1}')"
  } >> "$GITHUB_OUTPUT"
  echo "Reused canonical release archive: $EXPECTED_NAME" >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi
if [ "$ALLOW_BUILD" != "true" ]; then
  echo "::error::Canonical release archive missing. Run Release / Package Assets first."
  exit 1
fi
if jq -e '(.body // "" | contains("<!-- release-publication:v1 ")) or .immutable or .draft == false' <<< "$RELEASE" >/dev/null; then
  echo "::error::Existing publication has no canonical release archive; refusing to rebuild"; exit 1
fi

WORKTREE="$RUNNER_TEMP/npm-release-source"
rm -rf "$WORKTREE"
git worktree add --detach "$WORKTREE" "$RELEASE_COMMIT"

cleanup() {
  git worktree remove --force "$WORKTREE" >/dev/null 2>&1 || true
}
trap cleanup EXIT

(
  cd "$WORKTREE"
  npm install --include=optional

  if [ "$PACKAGE_SELECTOR" = "." ]; then
    # Build first: typecheck and tests may import the package's dist exports.
    npm run build --if-present
    npm run typecheck --if-present
    npm run test --if-present
    npm pack --pack-destination "$ARTIFACT_DIRECTORY"
  else
    # Build transitive local workspace dependencies before checking the selected
    # package. This runs against the canonical release worktree, not the caller checkout.
    workspace-tools workspace-build-dependencies "$PACKAGE_NAME" > "$RUNNER_TEMP/release-workspace-dependencies"
    while IFS= read -r dependency; do
      echo "::group::Build workspace dependency $dependency"
      npm run build --workspace "$dependency" --if-present
      echo "::endgroup::"
    done < "$RUNNER_TEMP/release-workspace-dependencies"
    npm run build --workspace "$PACKAGE_NAME" --if-present
    npm run typecheck --workspace "$PACKAGE_NAME" --if-present
    npm run test --workspace "$PACKAGE_NAME" --if-present
    npm pack \
      --workspace "$PACKAGE_NAME" \
      --pack-destination "$ARTIFACT_DIRECTORY"
  fi
)

# Lifecycle scripts may write to stdout during npm pack. Discover the
# tarball in the dedicated, freshly cleared artifact directory instead.
shopt -s nullglob
artifacts=("$ARTIFACT_DIRECTORY"/*.tgz)
if [ "${#artifacts[@]}" -ne 1 ]; then
  echo "::error::Expected exactly one npm package artifact; found ${#artifacts[@]}."
  exit 1
fi
ARTIFACT_PATH="${artifacts[0]}"
cleanup
trap - EXIT

if [ ! -f "$ARTIFACT_PATH" ]; then
  echo "::error::Package artifact was not created."
  exit 1
fi

{
  echo "source=$ARTIFACT_SOURCE"
  echo "path=$ARTIFACT_PATH"
  echo "filename=$(basename "$ARTIFACT_PATH")"
  echo "sha1=$(shasum -a 1 "$ARTIFACT_PATH" | awk '{print $1}')"
} >> "$GITHUB_OUTPUT"

{
  echo "## npm package artifact"
  echo
  echo "| Field | Value |"
  echo "| --- | --- |"
  printf '| Source | **%s** |\n' "$ARTIFACT_SOURCE"
  printf '| Release tag | `%s` |\n' "$RELEASE_TAG"
  printf '| Source commit | `%s` |\n' "$RELEASE_COMMIT"
  printf '| Artifact | `%s` |\n' "$(basename "$ARTIFACT_PATH")"
  printf '| SHA-1 | `%s` |\n' "$(shasum -a 1 "$ARTIFACT_PATH" | awk '{print $1}')"
  echo
  echo "> The canonical release archive is created once and reused for subsequent registry publication."
} >> "$GITHUB_STEP_SUMMARY"
