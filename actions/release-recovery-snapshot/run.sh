set -euo pipefail
case "$OPERATION" in
  reset|restore) ;;
  *) echo "::error::Unsupported recovery operation: $OPERATION"; exit 1 ;;
esac
PACKAGE="$(workspace-tools remote-recovery-package -- "$GITHUB_REPOSITORY" "$TARGET_BRANCH" "$SELECTOR")"
PACKAGE_NAME="$(jq -er '.name' <<< "$PACKAGE")"
PACKAGE_DIRECTORY="$(jq -er '.directory' <<< "$PACKAGE")"
VERSION="$(jq -er '.version' <<< "$PACKAGE")"
# Restore may target a historical version different from the current manifest.
# Audit the explicitly requested tag; historical identity is validated in resolution.
if [ "$OPERATION" = restore ] && [ "$MATCH_MODE" = exact ]; then
  TAG="$EXACT_TAG"
else
  IDENTITY="$(workspace-tools recovery-identity "$PACKAGE_NAME" "$PACKAGE_DIRECTORY" "$VERSION" "$CUSTOM_TAG_PREFIX" "$MATCH_MODE" "$EXACT_TAG")"
  TAG="$(jq -er '.tag' <<< "$IDENTITY")"
fi
workspace-tools recovery-audit before "$GITHUB_REPOSITORY" "$TAG" "$OPERATION"
echo "canonical-tag=$TAG" >> "$GITHUB_OUTPUT"
SAFE_SELECTOR="$(printf '%s' "$SELECTOR" | tr '/@:' '---' | tr -cd '[:alnum:]_.-')"
echo "artifact-name=$OPERATION-before-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT-$SAFE_SELECTOR" >> "$GITHUB_OUTPUT"
echo "after-artifact-name=$OPERATION-after-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT-$SAFE_SELECTOR" >> "$GITHUB_OUTPUT"
