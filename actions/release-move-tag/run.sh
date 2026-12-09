set -euo pipefail
workspace-tools release-tag-move "$GH_REPO" "$RELEASE_TAG" "$RELEASE_COMMIT" \
  --dry-run "$DRY_RUN" --require-branch-head "$REQUIRE_BRANCH_HEAD"
