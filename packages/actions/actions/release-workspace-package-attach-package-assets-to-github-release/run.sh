set -euo pipefail

TARBALL="$CANONICAL_ARTIFACT_PATH"
if [ -z "$TARBALL" ] || [ ! -f "$TARBALL" ]; then
  echo "::error::Canonical npm artifact is unavailable for GitHub Release assets."
  exit 1
fi

SAFE_NAME="${PACKAGE_NAME#@}"
SAFE_NAME="${SAFE_NAME//\//-}"
ZIP_NAME="${SAFE_NAME}-${PACKAGE_VERSION}.zip"
ZIP_PATH="$RUNNER_TEMP/npm-package-artifacts/$ZIP_NAME"
EXTRACT_DIR="$RUNNER_TEMP/npm-release-package"

RELEASE="$(gh api "repos/$GH_REPO/releases/$RELEASE_ID")"
# Draft releases can have a GitHub-generated untagged-* tag_name.
MATCH="$(jq -c '[.]' <<< "$RELEASE" | node "$(node "$WORKSPACE_TOOLS_RESOLVE" release/find-canonical-release)" "$RELEASE_TAG")"
if [ -z "$MATCH" ] || [ "$(jq -r '.id' <<< "$MATCH")" != "$RELEASE_ID" ]; then
  echo "::error::Canonical release identity changed before asset upload."
  exit 1
fi
if jq -e '(.draft != true) or (.immutable == true) or (.body // "" | contains("<!-- release-publication:v1 "))' <<< "$RELEASE" >/dev/null; then
  echo "Completed release assets left unchanged."
  exit 0
fi
UPLOAD_URL="$(jq -er '.upload_url | split("{")[0]' <<< "$RELEASE")"
if [ "$UPLOAD_URL" != "https://uploads.github.com/repos/$GH_REPO/releases/$RELEASE_ID/assets" ]; then
  echo "::error::Unexpected canonical release asset upload URL."
  exit 1
fi
upload_asset() {
  local file="$1" content_type="$2" name encoded
  name="$(basename "$file")"
  encoded="$(jq -nr --arg name "$name" '$name | @uri')"
  gh api --method POST -H "Content-Type: $content_type" --input "$file" "$UPLOAD_URL?name=$encoded" |
    jq -e --arg name "$name" '.name == $name and .state == "uploaded"' >/dev/null
}
if ! jq -e --arg name "$(basename "$TARBALL")" 'any(.assets[]; .name == $name)' <<< "$RELEASE" >/dev/null; then
  upload_asset "$TARBALL" application/gzip
fi
if ! jq -e --arg name "$ZIP_NAME" 'any(.assets[]; .name == $name)' <<< "$RELEASE" >/dev/null; then
  rm -rf "$EXTRACT_DIR"
  mkdir -p "$EXTRACT_DIR"
  tar -xzf "$TARBALL" -C "$EXTRACT_DIR"
  (cd "$EXTRACT_DIR/package" && zip -qr "$ZIP_PATH" .)
  upload_asset "$ZIP_PATH" application/zip
fi

{
  echo "status=attached"
  echo "tarball=$(basename "$TARBALL")"
  echo "zip=$ZIP_NAME"
} >> "$GITHUB_OUTPUT"
