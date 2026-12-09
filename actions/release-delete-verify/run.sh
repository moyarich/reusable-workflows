set -euo pipefail

ENCODED_TAG="$(jq -rn --arg value "$RESOLVED_TAG" '$value | @uri')"

REF_ERROR="$(mktemp)"
if gh api "repos/$GH_REPO/git/ref/tags/$ENCODED_TAG" >/dev/null 2>"$REF_ERROR"; then
  echo "deleted=false" >> "$GITHUB_OUTPUT"
  echo "::error::Git tag still exists after cleanup: $RESOLVED_TAG"
  exit 1
elif ! grep -Eq '\(HTTP 404\)$' "$REF_ERROR"; then
  echo "deleted=false" >> "$GITHUB_OUTPUT"
  echo "::error::Cannot verify cleanup of $RESOLVED_TAG; tag state is unknown."
  exit 1
fi

RELEASE_STILL_EXISTS="$(
  gh api --paginate --slurp "repos/$GH_REPO/releases?per_page=100" |
    jq -r --arg tag "$RESOLVED_TAG" '
      [.[][] | select(.tag_name == $tag)] | length
    '
)"

if [ "$RELEASE_STILL_EXISTS" -ne 0 ]; then
  echo "deleted=false" >> "$GITHUB_OUTPUT"
  echo "::error::GitHub Release or draft still exists after cleanup: $RESOLVED_TAG"
  exit 1
fi

echo "deleted=true" >> "$GITHUB_OUTPUT"
