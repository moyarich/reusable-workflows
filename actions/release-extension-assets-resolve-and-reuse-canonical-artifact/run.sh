set -euo pipefail
case "$TYPE" in vscode|browser) ;; *) echo "::error::Unsupported extension artifact type"; exit 1;; esac
case "$DIRECTORY" in /*|..|../*|*/../*|*/..) exit 1;; esac
manifest="$DIRECTORY/package.json"
version="$(jq -er .version "$manifest")"
if [ "$TYPE" = vscode ]; then
  name="$(jq -er '.publisher + "." + .name' "$manifest")"
else
  name="$(jq -er .name "$manifest")"
fi
contract="$GITHUB_WORKSPACE/.github/artifact-runtime/actions/release/release-artifact.mjs"
filename="$(node "$contract" name "$TYPE" "$name" "$version" "$VARIANT")"
release="$(gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/releases?per_page=100" | node .github/artifact-runtime/actions/release/find-canonical-release.mjs "$TAG")"
id="$(jq -er .id <<< "$release")"
mkdir -p "$RUNNER_TEMP/canonical-extension"
file="$RUNNER_TEMP/canonical-extension/$filename"
asset="$(jq -c --arg name "$filename" '[.assets[]|select(.name==$name)]|if length>1 then error("duplicate asset") else .[0]//empty end' <<< "$release")"
if [ -n "$asset" ]; then
  digest="$(jq -er '.digest|select(test("^sha256:[a-f0-9]{64}$"))' <<< "$asset")"
  gh api -H "Accept: application/octet-stream" "repos/$GITHUB_REPOSITORY/releases/assets/$(jq -er .id <<< "$asset")" > "$file"
  node "$contract" verify "$TYPE" "$name" "$version" "$VARIANT" "$file" "$digest"
  echo "reuse=true" >> "$GITHUB_OUTPUT"
else
  jq -e '.draft == true and (.immutable != true) and ((.body // "") | contains("<!-- release-publication:v1 ") | not)' <<< "$release" >/dev/null
  echo "reuse=false" >> "$GITHUB_OUTPUT"
fi
{
  echo "name=$name"
  echo "version=$version"
  echo "filename=$filename"
  echo "file=$file"
  echo "id=$id"
} >> "$GITHUB_OUTPUT"
