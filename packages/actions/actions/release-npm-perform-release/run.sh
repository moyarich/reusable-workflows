set -euo pipefail

RELEASE_ARGS=(
  "--package=$ACTION_CONTEXT_1"
  "--mode=$VERSION_MODE"
  "--json"
)

if [ "$VERSION_MODE" != "package-json" ]; then
  RELEASE_ARGS+=("--version=$VERSION_REQUEST")
fi

RELEASE_JSON="$(
  node "$WORKSPACE_TOOLS_BIN/workspace-release.mjs" "${RELEASE_ARGS[@]}"
)"

echo "$RELEASE_JSON" | jq -e \
  --arg expectedTag "$RELEASE_TAG" \
  --arg expectedName "$RELEASE_NAME" '
    type == "object" and
    .operation == "release" and
    .status == "success" and
    .identity.tagName == $expectedTag and
    .identity.releaseName == $expectedName
  ' >/dev/null

{
  echo "package-name=$(jq -r '.package.name' <<< "$RELEASE_JSON")"
  echo "package-selector=$(jq -r '.package.selector' <<< "$RELEASE_JSON")"
  echo "package-version=$(jq -r '.nextVersion' <<< "$RELEASE_JSON")"
  echo "status=$(jq -r '.status' <<< "$RELEASE_JSON")"
  echo "can-release=true"
  echo "release-tag=$(jq -r '.identity.tagName' <<< "$RELEASE_JSON")"
  echo "release-name=$(jq -r '.identity.releaseName' <<< "$RELEASE_JSON")"
  echo "release-json<<EOF"
  echo "$RELEASE_JSON" | jq -c .
  echo "EOF"
} >> "$GITHUB_OUTPUT"

{
  echo "## Release created"
  echo
  echo "| Setting | Value |"
  echo "| --- | --- |"
  printf '| Version | `%s` |\n' "$(jq -r '.nextVersion' <<< "$RELEASE_JSON")"
  printf '| Git tag | `%s` |\n' "$(jq -r '.identity.tagName' <<< "$RELEASE_JSON")"
  echo "| GitHub Release | **draft** |"
  echo
} >> "$GITHUB_STEP_SUMMARY"
