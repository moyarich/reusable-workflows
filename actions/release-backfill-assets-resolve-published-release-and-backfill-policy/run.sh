set -euo pipefail
[[ "$EXPECTED_SHA" =~ ^[a-f0-9]{64}$ ]] || { echo "::error::Expected an independently recorded SHA-256 digest"; exit 1; }
case "$RECOVERY_SOURCE" in
  actions) ;;
  npm|github) [ "$TYPE" = npm ] || { echo "::error::Package registry recovery requires an npm artifact"; exit 1; };;
  openvsx|marketplace) [ "$TYPE" = vscode ] || { echo "::error::Extension registry recovery requires a VSIX"; exit 1; };;
  *) echo "::error::Unsupported recovery source"; exit 1;;
esac
case "$DIRECTORY" in /*|..|../*|*/../*|*/..) exit 1;; esac
commit="$(git rev-parse --verify "refs/tags/$TAG^{commit}")"
test "$(git rev-parse HEAD)" = "$commit"
manifest="$DIRECTORY/package.json"
version="$(jq -er .version "$manifest")"
if [ "$TYPE" = vscode ]; then
  name="$(jq -er '.publisher + "." + .name' "$manifest")"
else
  name="$(jq -er .name "$manifest")"
fi
contract="$(node "$WORKSPACE_TOOLS_RESOLVE" release/release-artifact)"
filename="$(node "$contract" name "$TYPE" "$name" "$version" "$VARIANT")"
release="$(gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/releases?per_page=100" | jq -ce --arg tag "$TAG" '[.[][] | select(.tag_name == $tag)] | select(length == 1) | .[0]')"
id="$(jq -er .id <<< "$release")"
plan="$(node --input-type=module -e 'const {planPublishedAssetBackfill} = await import((await import("node:child_process")).execFileSync("node", [process.env.WORKSPACE_TOOLS_RESOLVE, "release/release-artifact"], { encoding: "utf8" }).trim()); console.log(JSON.stringify(planPublishedAssetBackfill(JSON.parse(process.argv[1]),process.argv[2],process.argv[3])));' "$release" "$filename" "sha256:$EXPECTED_SHA")"
if [ "$(jq -r .action <<< "$plan")" = attach ] && [ "$RECOVERY_SOURCE" = actions ]; then
  [[ "$ORIGINAL_RUN" =~ ^[0-9]+$ ]] || { echo "::error::Invalid original run ID"; exit 1; }
  run="$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$ORIGINAL_RUN")"
  jq -e --arg commit "$commit" '.conclusion == "success" and .head_sha == $commit' <<< "$run" >/dev/null
  test -n "$ORIGINAL_ARTIFACT"
fi
{
  echo "commit=$commit"
  echo "name=$name"
  echo "version=$version"
  echo "filename=$filename"
  echo "release-id=$id"
  echo "action=$(jq -r .action <<< "$plan")"
  echo "asset-id=$(jq -r '.assetId // empty' <<< "$plan")"
} >> "$GITHUB_OUTPUT"
