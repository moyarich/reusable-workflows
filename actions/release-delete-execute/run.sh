set -euo pipefail
# Require the resolved existence flags to agree with the selected identities.
if { [ "$RELEASE_EXISTS" = true ] && [ -z "$RELEASE_ID" ]; } ||
   { [ "$RELEASE_EXISTS" != true ] && [ -n "$RELEASE_ID" ]; } ||
   { [ "$TAG_EXISTS" = true ] && [ -z "$EXPECTED_TAG_SHA" ]; } ||
   { [ "$TAG_EXISTS" != true ] && [ -n "$EXPECTED_TAG_SHA" ]; }; then
  echo "::error::Inconsistent deletion identity"
  exit 1
fi
workspace-tools release-delete-operation execute "$GH_REPO" "$RESOLVED_TAG" \
  --release-id "$RELEASE_ID" --tag-sha "$EXPECTED_TAG_SHA" >> "$GITHUB_OUTPUT"
