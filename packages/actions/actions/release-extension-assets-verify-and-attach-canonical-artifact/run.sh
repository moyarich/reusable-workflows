set -euo pipefail
digest="$(node "$(node "$WORKSPACE_TOOLS_RESOLVE" release/release-artifact)" verify "$TYPE" "$NAME" "$VERSION" "$VARIANT" "$FILE")"
if [ "$DRY_RUN" != true ] && [ "$REUSE" != true ]; then
  release="$(gh api "repos/$GITHUB_REPOSITORY/releases/$ID")"
  jq -e --arg tag "$TAG" '.tag_name==$tag and .draft==true and (.immutable!=true) and ((.body // "")|contains("<!-- release-publication:v1 ")|not)' <<< "$release" >/dev/null
  gh release upload "$TAG" "$FILE" --repo "$GITHUB_REPOSITORY"
fi
echo "name=$(basename "$FILE")" >> "$GITHUB_OUTPUT"
echo "digest=$digest" >> "$GITHUB_OUTPUT"
