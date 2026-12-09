set -euo pipefail
gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/releases?per_page=100" > "$RUNNER_TEMP/repository-releases.json"
node "$(node "$WORKSPACE_TOOLS_RESOLVE" "prepare-release/repository-release-plan-cli")" verify "$RUNNER_TEMP/repository-releases.json"
