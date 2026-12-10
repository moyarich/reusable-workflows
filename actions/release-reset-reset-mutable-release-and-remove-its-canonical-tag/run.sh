set -euo pipefail
workspace-tools release-reset-operation "$GITHUB_REPOSITORY" "$RELEASE_TAG" "$RELEASE_ID" --dry-run "$DRY_RUN"
