set -euo pipefail

REF="$(workspace-tools github-tag-ref "$GH_REPO" "$RESOLVED_TAG")"
if [ "$(jq -r '.state' <<< "$REF")" != absent ]; then
  echo "deleted=false" >> "$GITHUB_OUTPUT"
  echo "::error::Git tag still exists after cleanup: $RESOLVED_TAG"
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
