set -euo pipefail
gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/releases?per_page=100" > "$RUNNER_TEMP/repository-releases.json"
workspace-tools repository-release-plan verify "$RUNNER_TEMP/repository-releases.json"
