set -euo pipefail
if [[ "$SUPERSEDED" == true ]]; then
  echo "action=skipped" >> "$GITHUB_OUTPUT"
  echo "url=$EXISTING_URL" >> "$GITHUB_OUTPUT"
  exit 0
fi
DELIMITER="RELEASE_BODY_$(date +%s%N)"
{
  echo "body<<$DELIMITER"
  cat "$BODY_FILE"
  echo "$DELIMITER"
} >> "$GITHUB_OUTPUT"
if [ "$ELIGIBLE" != "true" ]; then
  echo "action=skipped" >> "$GITHUB_OUTPUT"
  echo "url=$EXISTING_URL" >> "$GITHUB_OUTPUT"
  exit 0
fi
if [ "$ACTUAL_TAG" != "$RELEASE_TAG" ] || [ "$(cat "$BODY_FILE")" != "$(printf '%s' "$ACTUAL_BODY")" ]; then
  echo "::error::Native Release Drafter returned unexpected tag or body."
  exit 1
fi
if [ "$DRY_RUN" = "true" ]; then
  echo "action=previewed" >> "$GITHUB_OUTPUT"
  echo "url=$EXISTING_URL" >> "$GITHUB_OUTPUT"
  exit 0
fi
if [ -z "$RELEASE_ID" ] || { [ -n "$EXISTING_ID" ] && [ "$RELEASE_ID" != "$EXISTING_ID" ]; }; then
  echo "::error::Native Release Drafter did not update the expected release ID."
  exit 1
fi
RELEASE="$(gh api "repos/$GH_REPO/releases/$RELEASE_ID")"
verified="$(jq -c '[.]' <<< "$RELEASE" | node .github/reusable-workflows-runtime/actions/release/find-canonical-release.mjs "$RELEASE_TAG")"
if ! jq -e --arg id "$RELEASE_ID" '.draft == true and (.id | tostring) == $id' <<< "$verified" >/dev/null; then
  echo "::error::Draft verification failed: release ID $RELEASE_ID, canonical tag $RELEASE_TAG, returned tag $(jq -r .tag_name <<< "$RELEASE")."
  exit 1
fi
if [ "$(jq -r '.body // ""' <<< "$RELEASE")" != "$(cat "$BODY_FILE")" ]; then
  echo "::error::Stored release notes differ from the reconciled body."
  exit 1
fi
ACTION=created
if [ -n "$EXISTING_ID" ]; then ACTION=updated; fi
echo "action=$ACTION" >> "$GITHUB_OUTPUT"
echo "url=$RELEASE_URL" >> "$GITHUB_OUTPUT"
