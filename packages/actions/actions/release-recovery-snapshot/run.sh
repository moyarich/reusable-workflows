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
RELEASES="$(gh api --paginate --slurp "$REPO/releases?per_page=100")"
MATCHING_RELEASES="$(jq -c --arg tag "$TAG" '[.[][] | select(.tag_name == $tag)]' <<< "$RELEASES")"
if [ "$(jq length <<< "$MATCHING_RELEASES")" -gt 1 ]; then
  echo "::error::Several release records share $TAG; before-state is ambiguous."
  exit 1
fi
RELEASE="$(jq -c 'first // empty' <<< "$MATCHING_RELEASES")"
TAG_STATE=absent
TAG_SHA=""
RESPONSE="$(mktemp)"
trap 'rm -f "$RESPONSE" "$RESPONSE.err"' EXIT
ENCODED_TAG="$(jq -rn --arg value "$TAG" '$value | @uri')"
if gh api "$REPO/git/ref/tags/$ENCODED_TAG" > "$RESPONSE" 2>"$RESPONSE.err"; then
  TAG_SHA="$(jq -er '.object.sha | select(type == "string" and test("^[a-fA-F0-9]{40}$"))' < "$RESPONSE")"
  TAG_STATE=present
elif grep -Eq '\(HTTP 404\)$' "$RESPONSE.err"; then
  TAG_STATE=absent
else
  echo "::error::Cannot verify existing tag $TAG; state is unknown."
  cat "$RESPONSE.err" >&2
  exit 1
fi
if [ -n "$RELEASE" ]; then
  jq -n --arg tag "$TAG" --arg sha "$TAG_SHA" --arg tagState "$TAG_STATE" --argjson release "$RELEASE" '{tag:$tag,tag_state:$tagState,tag_sha:$sha,release:{id:$release.id,name:$release.name,draft:$release.draft,immutable:$release.immutable,prerelease:$release.prerelease,updated_at:$release.updated_at}}' > before.json
else
  jq -n --arg tag "$TAG" --arg sha "$TAG_SHA" --arg tagState "$TAG_STATE" '{tag:$tag,tag_state:$tagState,tag_sha:$sha,release:null}' > before.json
fi
echo "canonical-tag=$TAG" >> "$GITHUB_OUTPUT"
SAFE_SELECTOR="$(printf '%s' "$SELECTOR" | tr '/@:' '---' | tr -cd '[:alnum:]_.-')"
echo "artifact-name=$OPERATION-before-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT-$SAFE_SELECTOR" >> "$GITHUB_OUTPUT"
echo "after-artifact-name=$OPERATION-after-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT-$SAFE_SELECTOR" >> "$GITHUB_OUTPUT"
if [ "$OPERATION" = restore ]; then
  {
    echo "## Before recovery (GitHub API)"
    echo
    echo '~~~json'
    jq '.' before.json
    echo '~~~'
  } >> "$GITHUB_STEP_SUMMARY"
fi
