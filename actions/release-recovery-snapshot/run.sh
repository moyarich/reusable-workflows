set -euo pipefail
case "$OPERATION" in
  reset|restore) ;;
  *) echo "::error::Unsupported recovery operation: $OPERATION"; exit 1 ;;
esac
REPO="repos/$GITHUB_REPOSITORY"
MANIFEST_PATH=""
if [ "$SELECTOR" = "." ]; then
  MANIFEST_PATH=package.json
elif [[ "$SELECTOR" == packages/* ]]; then
  MANIFEST_PATH="${SELECTOR%/}/package.json"
fi
if [ -z "$MANIFEST_PATH" ]; then
  TREE="$(gh api "$REPO/git/trees/$TARGET_BRANCH?recursive=1")"
  if ! jq -e '.truncated == false' <<< "$TREE" >/dev/null; then
    echo "::error::Repository tree is truncated or unverifiable."
    exit 1
  fi
  mapfile -t FILES < <(jq -r '.tree[] | select(.type == "blob" and (.path == "package.json" or (.path | endswith("/package.json")))) | .path' <<< "$TREE")
  MATCHES=()
  for path in "${FILES[@]}"; do
    CONTENT="$(gh api "$REPO/contents/$path?ref=$TARGET_BRANCH" --jq '.content' | base64 -d)"
    if [ "$(jq -r '.name // ""' <<< "$CONTENT")" = "$SELECTOR" ]; then
      MATCHES+=("$path")
    fi
  done
  if [ "${#MATCHES[@]}" -ne 1 ]; then
    echo "::error::Expected exactly one matching manifest for $SELECTOR, found ${#MATCHES[@]}."
    exit 1
  fi
  MANIFEST_PATH="${MATCHES[0]}"
fi
MANIFEST="$(gh api "$REPO/contents/$MANIFEST_PATH?ref=$TARGET_BRANCH" --jq '.content' | base64 -d)"
VERSION="$(jq -er '.version' <<< "$MANIFEST")"
PACKAGE_NAME="$(jq -er '.name' <<< "$MANIFEST")"
if [ -n "$CUSTOM_TAG_PREFIX" ]; then
  TAG="$CUSTOM_TAG_PREFIX$VERSION"
else
  TAG="$PACKAGE_NAME@$VERSION"
fi
if [ "$MATCH_MODE" = exact ]; then
  TAG="$EXACT_TAG"
fi
workspace-tools recovery-audit before "$GITHUB_REPOSITORY" "$TAG" "$OPERATION"
echo "canonical-tag=$TAG" >> "$GITHUB_OUTPUT"
SAFE_SELECTOR="$(printf '%s' "$SELECTOR" | tr '/@:' '---' | tr -cd '[:alnum:]_.-')"
echo "artifact-name=$OPERATION-before-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT-$SAFE_SELECTOR" >> "$GITHUB_OUTPUT"
echo "after-artifact-name=$OPERATION-after-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT-$SAFE_SELECTOR" >> "$GITHUB_OUTPUT"
