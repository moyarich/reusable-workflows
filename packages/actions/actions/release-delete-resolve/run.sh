set -euo pipefail

ARGS=()
if [ "$EXACT_ONLY" = "true" ]; then
  ARGS+=(--exact-only)
fi
workspace-tools release-delete-target "${ARGS[@]}" -- "$GH_REPO" "$TAG_QUERY" >> "$GITHUB_OUTPUT"
