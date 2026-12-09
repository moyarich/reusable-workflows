set -euo pipefail
workspace-tools release-delete-operation verify "$GH_REPO" "$RESOLVED_TAG" >> "$GITHUB_OUTPUT"
