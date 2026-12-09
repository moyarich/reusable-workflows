set -euo pipefail
contract="$GITHUB_WORKSPACE/.github/artifact-runtime/actions/release/release-artifact.mjs"
filename="$(node "$contract" name "$TYPE" "$NAME" "$VERSION" "$VARIANT")"
release="$(gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/releases?per_page=100" | node .github/artifact-runtime/actions/release/find-canonical-release.mjs "$TAG")"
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
cp "$file" extension.zip
