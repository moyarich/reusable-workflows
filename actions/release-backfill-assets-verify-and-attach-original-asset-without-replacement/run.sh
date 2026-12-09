set -euo pipefail
contract="$(node "$WORKSPACE_TOOLS_RESOLVE" release/release-artifact)"
mkdir -p "$RUNNER_TEMP/verified-release-asset"
file="$RUNNER_TEMP/verified-release-asset/$FILENAME"
if [ "$ACTION" = reuse ]; then
  gh api -H "Accept: application/octet-stream" "repos/$GITHUB_REPOSITORY/releases/assets/$ASSET_ID" > "$file"
else
  suffix="${FILENAME##*.}"
  mapfile -d '' -t archives < <(find "$RUNNER_TEMP/original-release-asset" -type f -name "*.$suffix" -print0)
  [ "${#archives[@]}" -eq 1 ] || { echo "::error::Expected exactly one original archive of the requested type"; exit 1; }
  cp "${archives[0]}" "$file"
fi
node "$contract" verify "$TYPE" "$NAME" "$VERSION" "$VARIANT" "$file" "sha256:$EXPECTED_SHA"
encoded_tag="$(jq -rn --arg tag "$TAG" '$tag|@uri')"
test "$(gh api "repos/$GITHUB_REPOSITORY/commits/$encoded_tag" --jq .sha)" = "$COMMIT"
release="$(gh api "repos/$GITHUB_REPOSITORY/releases/$RELEASE_ID")"
jq -e --arg tag "$TAG" '.tag_name == $tag' <<< "$release" >/dev/null
decision="$(node --input-type=module -e 'const {planPublishedAssetBackfill} = await import((await import("node:child_process")).execFileSync("node", [process.env.WORKSPACE_TOOLS_RESOLVE, "release/release-artifact"], { encoding: "utf8" }).trim()); console.log(planPublishedAssetBackfill(JSON.parse(process.argv[1]),process.argv[2],process.argv[3]).action);' "$release" "$FILENAME" "sha256:$EXPECTED_SHA")"
if [ "$decision" = reuse ]; then
  status=reused
elif [ "$DRY_RUN" = true ]; then
  status=ready
elif [ "$ACTION" != attach ]; then
  echo "::error::Release asset was removed during verification; rerun explicitly."
  exit 1
else
  gh release upload "$TAG" "$file" --repo "$GITHUB_REPOSITORY"
  gh api "repos/$GITHUB_REPOSITORY/releases/$RELEASE_ID" | jq -e --arg name "$FILENAME" --arg digest "sha256:$EXPECTED_SHA" '[.assets[] | select(.name == $name and .state == "uploaded" and .digest == $digest)] | length == 1' >/dev/null
  status=attached
fi
echo "status=$status" >> "$GITHUB_OUTPUT"
printf 'Canonical asset: %s (%s)\n' "$FILENAME" "$status" >> "$GITHUB_STEP_SUMMARY"
