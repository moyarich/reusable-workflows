set -euo pipefail
RELEASES_FILE="$RUNNER_TEMP/persistent-draft-releases.json"
gh api --paginate --slurp "repos/$GH_REPO/releases?per_page=100" > "$RELEASES_FILE"
export RELEASES_FILE
node "$(node "$WORKSPACE_TOOLS_RESOLVE" "release-identity/persistent-draft-cli")"
