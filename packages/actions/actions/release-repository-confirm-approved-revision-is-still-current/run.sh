set -euo pipefail
live="$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq .object.sha)"
workspace-tools repository-release-routing verify "$SHA" "$GITHUB_SHA" "$GITHUB_REF" "$live"
test "$(git rev-parse HEAD)" = "$SHA"
