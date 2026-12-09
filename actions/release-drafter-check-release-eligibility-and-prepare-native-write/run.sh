set -euo pipefail

# A path-scoped PR can touch only tests or release bookkeeping.
# Compare the actual package tree against its last published tag.
# Keep explicit release requests, first releases, root targets, and
# custom include-path scopes unchanged.
if [ "$AUTO_DRAFT" = "true" ] && [ -n "$PREVIOUS_TAG" ] && [ -n "$TARGET_PATH" ] && [ "$TARGET_PATH" != "." ] && [ "$INCLUDE_PATHS" = "[]" ] && [ -z "$SEED_BODY_BASE64" ]; then
  HAS_PACKAGE_CHANGES="$(workspace-tools has-draft-package-changes "$TARGET_PATH" "$PREVIOUS_TAG"
  )"
  if [ "$HAS_PACKAGE_CHANGES" = "false" ]; then
    echo "No release-relevant package changes since $PREVIOUS_TAG."
    echo "eligible=false" >> "$GITHUB_OUTPUT"
    echo "url=$EXISTING_URL" >> "$GITHUB_OUTPUT"
    exit 0
  fi
fi

# The shared template marks each included merged PR. Do not create
# empty follow-up drafts for packages without eligible changes.
if [ "$AUTO_DRAFT" = "true" ] && [ -n "$PREVIOUS_TAG" ] && [ -z "$EXISTING_ID" ] && ! grep -Eq '<!-- release-draft-sync:pr=[0-9]+ -->' <<< "$NATIVE_BODY"; then
  echo "eligible=false" >> "$GITHUB_OUTPUT"
  echo "url=" >> "$GITHUB_OUTPUT"
  exit 0
fi

# Native v7.11.0 picks the first draft matching tag-prefix, not
# the requested tag. Narrow its write configuration to the complete
# tag and fail closed if another draft could match that prefix.
# Keep the published-release baseline from the discovery pass.
RELEASES_FILE="$RUNNER_TEMP/native-write-releases.json"
gh api --paginate --slurp "repos/$GH_REPO/releases?per_page=100" > "$RELEASES_FILE"
workspace-tools prepare-native-draft-write "$RELEASES_FILE"
