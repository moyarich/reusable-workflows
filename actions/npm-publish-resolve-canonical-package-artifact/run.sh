set -euo pipefail

ARTIFACT_DIRECTORY="$RUNNER_TEMP/npm-package-artifacts"

ARTIFACT_SOURCE="canonical-tag"
if [ -z "$RELEASE_COMMIT" ]; then
  echo "::error::Cannot resolve the canonical Git tag commit for $ACTION_RELEASE_TAG."
  exit 1
fi

contract=".github/reusable-workflows-runtime/actions/release/release-artifact.mjs"
EXPECTED_NAME="$(node "$contract" name npm "$PACKAGE_NAME" "$PACKAGE_VERSION" "")"
RELEASE="$(gh api "repos/$GITHUB_REPOSITORY/releases/$RELEASE_ID")"
ASSETS="$(jq -c --arg name "$EXPECTED_NAME" '[.assets[] | select(.name == $name)]' <<< "$RELEASE")"
if [ "$(jq length <<< "$ASSETS")" -gt 1 ]; then
  echo "::error::Ambiguous canonical release archive"; exit 1
fi
if [ "$(jq length <<< "$ASSETS")" -eq 1 ]; then
  ASSET_ID="$(jq -er '.[0] | select(.state == "uploaded") | .id' <<< "$ASSETS")"
  EXPECTED_DIGEST="$(jq -er '.[0].digest | select(test("^sha256:[a-f0-9]{64}$"))' <<< "$ASSETS")"
  ARTIFACT_PATH="$ARTIFACT_DIRECTORY/$EXPECTED_NAME"
  gh api -H "Accept: application/octet-stream" "repos/$GITHUB_REPOSITORY/releases/assets/$ASSET_ID" > "$ARTIFACT_PATH"
  node "$contract" verify npm "$PACKAGE_NAME" "$PACKAGE_VERSION" "" "$ARTIFACT_PATH" "$EXPECTED_DIGEST" >/dev/null
  {
    echo "source=release-asset"
    echo "path=$ARTIFACT_PATH"
    echo "filename=$EXPECTED_NAME"
    echo "sha1=$(shasum -a 1 "$ARTIFACT_PATH" | awk '{print $1}')"
  } >> "$GITHUB_OUTPUT"
  echo "Reused canonical release archive: $EXPECTED_NAME" >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi
echo "::error::Canonical release archive missing. Run Release / Package Assets first."
exit 1
