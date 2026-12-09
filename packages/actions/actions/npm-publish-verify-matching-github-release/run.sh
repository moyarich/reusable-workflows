set -euo pipefail

RELEASE="$(
  gh api --paginate --slurp "repos/$GH_REPO/releases?per_page=100" |
    node .github/reusable-workflows-runtime/actions/release/find-canonical-release.mjs "$RELEASE_TAG"
)"

VALID=true
REASON=""
RELEASE_STATE="missing"

if [ -z "$RELEASE" ]; then
  VALID=false
  REASON="No matching GitHub Release exists for $RELEASE_TAG."
  RELEASE_ID=""
  RELEASE_URL=""
  RELEASE_DRAFT=false
  RELEASE_IMMUTABLE=false
  ACTUAL_NAME=""
else
  RELEASE_ID="$(jq -r '.id' <<< "$RELEASE")"
  RELEASE_URL="$(jq -r '.html_url' <<< "$RELEASE")"
  RELEASE_DRAFT="$(jq -r '.draft' <<< "$RELEASE")"
  RELEASE_IMMUTABLE="$(jq -r '.immutable // false' <<< "$RELEASE")"
  ACTUAL_NAME="$(jq -r '.name // ""' <<< "$RELEASE")"
  RELEASE_STATE="$([ "$RELEASE_DRAFT" = "true" ] && echo draft || echo published)"

  if [ "$ACTUAL_NAME" != "$RELEASE_NAME" ]; then
    VALID=false
    REASON="GitHub Release name does not match the canonical release identity."
  fi
fi

{
  echo "valid=$VALID"
  echo "id=$RELEASE_ID"
  echo "url=$RELEASE_URL"
  echo "draft=$RELEASE_DRAFT"
  echo "immutable=$RELEASE_IMMUTABLE"
  echo "state=$RELEASE_STATE"
  echo "reason=$REASON"
} >> "$GITHUB_OUTPUT"

{
  echo "## GitHub Release"
  echo
  echo "| Check | Value |"
  echo "| --- | --- |"
  printf '| Release tag | `%s` |\n' "$RELEASE_TAG"
  printf '| Release name | `%s` |\n' "$RELEASE_NAME"
  echo "| Release state | **$RELEASE_STATE** |"
  echo "| Immutable | **$RELEASE_IMMUTABLE** |"
  echo "| Matching release identity | **$VALID** |"
  printf '| Release URL | %s |\n' "${RELEASE_URL:-unavailable}"
  if [ -n "$REASON" ]; then
    printf '| Reason | %s |\n' "$REASON"
  fi
  echo
} >> "$GITHUB_STEP_SUMMARY"

if [ "$VALID" != "true" ]; then
  echo "::error::$REASON"
  echo "::error::This release-oriented publish workflow requires a matching GitHub Release identity."
  exit 1
fi
