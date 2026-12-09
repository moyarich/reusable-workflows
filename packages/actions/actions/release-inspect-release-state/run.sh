set -euo pipefail

TAG_COMMIT="$(git rev-parse --verify --quiet "refs/tags/$RELEASE_TAG^{commit}" || true)"
TARGET_COMMIT="$(git rev-parse HEAD)"
if [[ -n "$EXPECTED_BRANCH" ]]; then
  live="$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/$EXPECTED_BRANCH" --jq .object.sha)"
  node .github/reusable-workflows-runtime/actions/release/publication-guards.mjs branch "$TARGET_COMMIT" "$live"
fi

if [ -n "$TAG_COMMIT" ] && [ "$TAG_COMMIT" != "$TARGET_COMMIT" ]; then
  if [ "$DRY_RUN" = "true" ]; then
    echo "::warning::Dry-run: immutable tag $RELEASE_TAG points to $TAG_COMMIT, not $TARGET_COMMIT. No mutation attempted."
    echo "tag-conflict=true" >> "$GITHUB_OUTPUT"
  else
    echo "::error::Immutable tag $RELEASE_TAG already points to $TAG_COMMIT, not $TARGET_COMMIT."
    exit 1
  fi
fi

RELEASE="$(
  gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/releases?per_page=100" |
    node .github/reusable-workflows-runtime/actions/release/find-canonical-release.mjs "$RELEASE_TAG"
)"

if [ -n "$EXISTING_DRAFT_ID" ] && { [ -z "$RELEASE" ] || [ "$(jq -r '.draft' <<< "$RELEASE")" = "true" ]; }; then
  jq -e --arg id "$EXISTING_DRAFT_ID" '.draft == true and (.id | tostring) == $id' <<< "$RELEASE" >/dev/null || { echo "::error::Selected draft changed or disappeared"; exit 1; }
fi

if [[ -n "$EXPECTED_DRAFT_BODY" ]]; then
  node .github/reusable-workflows-runtime/actions/release/publication-guards.mjs draft <<< "$RELEASE"
fi

{
  echo "tag-exists=$([ -n "$TAG_COMMIT" ] && echo true || echo false)"
  echo "target-commit=$TARGET_COMMIT"
  if [ -n "$RELEASE" ]; then
    echo "release-exists=true"
    echo "release-id=$(jq -r '.id' <<< "$RELEASE")"
    echo "release-url=$(jq -r '.html_url' <<< "$RELEASE")"
    echo "release-draft=$(jq -r '.draft' <<< "$RELEASE")"
  else
    echo "release-exists=false"
  fi
} >> "$GITHUB_OUTPUT"
