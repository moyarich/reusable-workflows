set -euo pipefail
workspace-tools recovery-audit after "$GITHUB_REPOSITORY" "$RELEASE_TAG" "$OPERATION" --dry-run "$DRY_RUN" --resolve-result "$RESOLVE_RESULT"
