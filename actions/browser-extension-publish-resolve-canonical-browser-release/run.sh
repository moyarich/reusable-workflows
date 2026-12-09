set -euo pipefail
target="$(node "$(node "$WORKSPACE_TOOLS_RESOLVE" release/release-target)" "$PACKAGE_DIR" browser v "$REQUESTED_TAG")"
version="$(jq -er .version <<< "$target")"
name="$(jq -er .name <<< "$target")"
tag="$(jq -er .tag <<< "$target")"
PACKAGE_DIR="$(jq -er .directory <<< "$target")"
commit="$(git rev-parse --verify "refs/tags/$tag^{commit}")"
manifest="${PACKAGE_DIR%/}/package.json"
git show "$commit:${manifest#./}" | jq -e --arg name "$name" --arg version "$version" '.name==$name and .version==$version' >/dev/null
echo "version=$version" >> "$GITHUB_OUTPUT"
echo "name=$name" >> "$GITHUB_OUTPUT"
echo "tag=$tag" >> "$GITHUB_OUTPUT"
echo "commit=$commit" >> "$GITHUB_OUTPUT"
