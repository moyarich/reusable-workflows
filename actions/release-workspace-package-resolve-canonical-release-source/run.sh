set -euo pipefail
commit="$(git rev-parse HEAD)"
if [ "$ACTION_CONTEXT_1" != true ]; then
  test "$(git rev-parse "refs/tags/$TAG^{commit}")" = "$commit"
fi
releases="$(gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/releases?per_page=100")"
release="$(node .github/release/actions/release/find-canonical-release.mjs "$TAG" <<< "$releases")"
id="$(jq -r '.id // empty' <<< "$release")"
if [ "$ACTION_CONTEXT_1" != true ]; then test -n "$id"; fi
{
  echo "commit=$commit"
  echo "tag=$TAG"
  echo "id=$id"
} >> "$GITHUB_OUTPUT"
