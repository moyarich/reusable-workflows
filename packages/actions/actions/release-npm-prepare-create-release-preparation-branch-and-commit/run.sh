set -euo pipefail

case "$VERSION_MODE" in
  bump) VERSION_REQUEST="$VERSION_BUMP" ;;
  exact) VERSION_REQUEST="$EXACT_VERSION" ;;
esac

SAFE_TARGET="${TARGET_BRANCH//\//-}"
SAFE_RELEASE="${VERSION_REQUEST:-package-json}"
PREPARE_BRANCH="prepare-${SAFE_TARGET}-${SAFE_RELEASE}-${RUN_ID}"
git switch -c "$PREPARE_BRANCH"
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

RELEASE_ARGS=(
  "--package=${PACKAGE_SELECTOR}"
  "--mode=${VERSION_MODE}"
  "--version=${VERSION_REQUEST}"
  "--json"
)

RELEASE_JSON="$(node "$WORKSPACE_TOOLS_BIN/workspace-release.mjs" "${RELEASE_ARGS[@]}")"
PACKAGE_VERSION="$(jq -r .nextVersion <<< "$RELEASE_JSON")"
TAG="$(jq -r '.tag.name // .tag' <<< "$RELEASE_JSON")"

if [ -n "$TAG" ] && [ "$TAG" != "null" ]; then
  git tag -d "$TAG" >/dev/null 2>&1 || true
fi

echo "branch=$PREPARE_BRANCH" >> "$GITHUB_OUTPUT"
echo "version=$PACKAGE_VERSION" >> "$GITHUB_OUTPUT"
echo "tag=$TAG" >> "$GITHUB_OUTPUT"
