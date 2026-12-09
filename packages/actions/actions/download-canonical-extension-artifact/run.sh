set -euo pipefail
if [ "$TYPE" = vscode ]; then
target="$(node "$GITHUB_ACTION_PATH/../release/release-target.mjs" "$DIRECTORY" "$TYPE" "${TAG_PREFIX:-v}" "$REQUESTED_TAG")"
NAME="$(jq -er .name <<< "$target")"
TAG="$(jq -er .tag <<< "$target")"
test "$(jq -er .version <<< "$target")" = "$VERSION"
DIRECTORY="$(jq -er .directory <<< "$target")"
commit="$(git rev-parse --verify "refs/tags/$TAG^{commit}")"
manifest="${DIRECTORY%/}/package.json"
manifest="${manifest#./}"
git show "$commit:$manifest" | jq -e --arg name "$NAME" --arg version "$VERSION" '(.publisher+"."+ .name)==$name and .version==$version' >/dev/null
fi
contract="$GITHUB_ACTION_PATH/../release/release-artifact.mjs"
filename="$(node "$contract" name "$TYPE" "$NAME" "$VERSION" "$VARIANT")"
release="$(gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/releases?per_page=100" | node "$GITHUB_ACTION_PATH/../release/find-canonical-release.mjs" "$TAG")"
asset="$(jq -ce --arg name "$filename" '[.assets[]|select(.name==$name and .state=="uploaded")]|select(length==1)|.[0]' <<< "$release")" || { echo "::error::Canonical archive missing. Run Release / Package Assets first."; exit 1; }
digest="$(jq -er '.digest|select(test("^sha256:[a-f0-9]{64}$"))' <<< "$asset")"
mkdir -p "$RUNNER_TEMP/canonical-extension"
file="$RUNNER_TEMP/canonical-extension/$filename"
gh api -H "Accept: application/octet-stream" "repos/$GITHUB_REPOSITORY/releases/assets/$(jq -er .id <<< "$asset")" > "$file"
node "$contract" verify "$TYPE" "$NAME" "$VERSION" "$VARIANT" "$file" "$digest"
echo "glob=$file" >> "$GITHUB_OUTPUT"
echo "name=$filename" >> "$GITHUB_OUTPUT"
echo "release-id=$(jq -r .id <<< "$release")" >> "$GITHUB_OUTPUT"
echo "release-draft=$(jq -r .draft <<< "$release")" >> "$GITHUB_OUTPUT"
if [ "$TYPE" = browser ]; then
  cp "$file" extension.zip
else
echo "release-tag=$TAG" >> "$GITHUB_OUTPUT"
echo "release-commit=$commit" >> "$GITHUB_OUTPUT"
echo "qualified-name=$NAME" >> "$GITHUB_OUTPUT"
fi
