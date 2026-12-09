set -euo pipefail
live="$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq .object.sha)"
node "$(node "$WORKSPACE_TOOLS_RESOLVE" "prepare-release/repository-release-routing-cli")" verify "$EXPECTED_SHA" "$GITHUB_SHA" "$GITHUB_REF" "$live"
test "$(git rev-parse HEAD)" = "$EXPECTED_SHA"
