set -euo pipefail

gh api --paginate --slurp "repos/$GH_REPO/releases?per_page=100" |
  workspace-tools recovery-mutation-guard "$RESOLVED_TAG" "$RELEASE_ID" >/dev/null

ENCODED_TAG="$(jq -rn --arg value "$RESOLVED_TAG" '$value | @uri')"
REF_ERROR="$(mktemp)"
trap 'rm -f "$REF_ERROR"' EXIT
if REF="$(gh api "repos/$GH_REPO/git/ref/tags/$ENCODED_TAG" 2>"$REF_ERROR")"; then
  LIVE_SHA="$(jq -er '.object.sha | select(type == "string" and test("^[a-fA-F0-9]{40}$"))' <<< "$REF")"
  if [ "$TAG_EXISTS" != "true" ] || [ "$LIVE_SHA" != "$EXPECTED_TAG_SHA" ]; then
    echo "::error::Tag changed since resolution."
    exit 1
  fi
elif [ "$TAG_EXISTS" = "true" ] || ! grep -Eq '\(HTTP 404\)$' "$REF_ERROR"; then
  echo "::error::Cannot confirm original tag state."
  exit 1
fi

if [ "$RELEASE_EXISTS" = "true" ] && [ -n "$RELEASE_ID" ]; then
  gh api --method DELETE "repos/$GH_REPO/releases/$RELEASE_ID"
fi

if [ "$TAG_EXISTS" = "true" ]; then
  gh api --paginate --slurp "repos/$GH_REPO/releases?per_page=100" |
    workspace-tools recovery-mutation-guard "$RESOLVED_TAG" "" >/dev/null
  LIVE_SHA="$(gh api "repos/$GH_REPO/git/ref/tags/$ENCODED_TAG" --jq '.object.sha')"
  if [ "$LIVE_SHA" != "$EXPECTED_TAG_SHA" ]; then
    echo "::error::Tag changed before deletion."
    exit 1
  fi
  gh api --method DELETE "repos/$GH_REPO/git/refs/tags/$ENCODED_TAG"
fi

if [ "$RELEASE_EXISTS" != "true" ] && [ "$TAG_EXISTS" != "true" ]; then
  echo "No GitHub Release or Git tag exists for $RESOLVED_TAG."
fi

echo "deleted=true" >> "$GITHUB_OUTPUT"
