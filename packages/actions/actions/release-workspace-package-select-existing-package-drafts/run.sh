set -euo pipefail
[[ "$COMMIT" == false ]] || { echo '::error::Draft selection does not prepare or commit versions.'; exit 1; }
gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/releases?per_page=100" > "$RUNNER_TEMP/package-releases.json"
workspace-tools select-existing-package-drafts "$RUNNER_TEMP/package-releases.json"
