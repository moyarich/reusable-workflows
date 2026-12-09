set -euo pipefail

TAGS="$(
  gh api --paginate "repos/$GH_REPO/tags?per_page=100" --jq '.[].name'
)"
RELEASES="$(
  gh api --paginate "repos/$GH_REPO/releases?per_page=100" --jq '.[].tag_name'
)"
CANDIDATES="$(
  {
    printf '%s\n' "$TAGS"
    printf '%s\n' "$RELEASES"
  } | sed '/^$/d' | sort -u
)"

EXACT="$(printf '%s\n' "$CANDIDATES" | grep -Fx -- "$TAG_QUERY" || true)"

if [ -n "$EXACT" ]; then
  RESOLVED_TAG="$EXACT"
  MATCH_COUNT=1
else
  MATCHES=""
  if [ "$EXACT_ONLY" != "true" ]; then
    MATCHES="$(
    printf '%s\n' "$CANDIDATES" |
      awk -v query="$TAG_QUERY" '
        BEGIN { q = tolower(query) }
        index(tolower($0), q) > 0
      '
  )"
  fi
  MATCH_COUNT="$(printf '%s\n' "$MATCHES" | sed '/^$/d' | wc -l | tr -d ' ')"

  if [ "$MATCH_COUNT" -eq 1 ]; then
    RESOLVED_TAG="$MATCHES"
  elif [ "$MATCH_COUNT" -eq 0 ]; then
    echo "tag=" >> "$GITHUB_OUTPUT"
    echo "tag-exists=false" >> "$GITHUB_OUTPUT"
    echo "release-exists=false" >> "$GITHUB_OUTPUT"
    echo "release-id=" >> "$GITHUB_OUTPUT"
    echo "release-assets=0" >> "$GITHUB_OUTPUT"
    echo "sha=" >> "$GITHUB_OUTPUT"
    echo "match-count=0" >> "$GITHUB_OUTPUT"
    echo "Nothing matched: $TAG_QUERY"
    exit 0
  else
    {
      echo "## Ambiguous release search"
      echo
      printf 'Search: `%s`\n\n' "$TAG_QUERY"
      echo "Matching release tags:"
      echo
      printf '%s\n' "$MATCHES" | sed 's/^/- `/' | sed 's/$/`/'
    } >> "$GITHUB_STEP_SUMMARY"

    echo "::error::Release search matched $MATCH_COUNT tags. Use a more specific value."
    exit 1
  fi
fi

TAG_EXISTS=false
TAG_SHA=""
ENCODED_TAG="$(jq -rn --arg value "$RESOLVED_TAG" '$value | @uri')"
REF_ERROR="$(mktemp)"
if REF="$(gh api "repos/$GH_REPO/git/ref/tags/$ENCODED_TAG" 2>"$REF_ERROR")"; then
  TAG_EXISTS=true
  TAG_SHA="$(jq -er '.object.sha | select(type == "string" and test("^[a-fA-F0-9]{40}$"))' <<< "$REF")"
elif ! grep -Eq '\(HTTP 404\)$' "$REF_ERROR"; then
  echo "::error::Cannot verify existing tag $RESOLVED_TAG; state is unknown."
  exit 1
fi

MATCHING_RELEASES="$(
  gh api --paginate --slurp "repos/$GH_REPO/releases?per_page=100" |
    jq -c --arg tag "$RESOLVED_TAG" '[.[][] | select(.tag_name == $tag)]'
)"
if [ "$(jq length <<< "$MATCHING_RELEASES")" -gt 1 ]; then
  echo "::error::Several release records share $RESOLVED_TAG; cleanup requires an unambiguous release."
  exit 1
fi
RELEASE="$(jq -c 'first // empty' <<< "$MATCHING_RELEASES")"

RELEASE_EXISTS=false
RELEASE_ID=""
RELEASE_ASSETS=0
RELEASE_DRAFT=false
if [ -n "$RELEASE" ]; then
  RELEASE_EXISTS=true
  RELEASE_ID="$(jq -r '.id' <<< "$RELEASE")"
  RELEASE_DRAFT="$(jq -r '.draft' <<< "$RELEASE")"
  RELEASE_ASSETS="$(jq -r '.assets | length' <<< "$RELEASE")"
fi

{
  echo "tag=$RESOLVED_TAG"
  echo "tag-exists=$TAG_EXISTS"
  echo "release-exists=$RELEASE_EXISTS"
  echo "release-id=$RELEASE_ID"
  echo "release-assets=$RELEASE_ASSETS"
  echo "release-draft=$RELEASE_DRAFT"
  echo "sha=$TAG_SHA"
  echo "match-count=$MATCH_COUNT"
} >> "$GITHUB_OUTPUT"
