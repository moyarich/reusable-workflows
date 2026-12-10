set -euo pipefail
if [[ "$GITHUB_EVENT_NAME" == workflow_dispatch ]]; then
  sha="$(workspace-tools repository-release-routing sha "$REQUESTED_SHA")"
  echo "sha=$sha" >> "$GITHUB_OUTPUT"
  exit 0
fi
for delay in 0 2 5 10; do
  sleep "$delay"
  gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/commits/$GITHUB_SHA/pulls?per_page=100" > "$RUNNER_TEMP/repository-pulls.json"
  pr="$(workspace-tools repository-release-routing route "$RUNNER_TEMP/repository-pulls.json" "$GITHUB_REPOSITORY" "$GITHUB_SHA")"
  if [[ -n "$pr" ]]; then
    echo "sha=$GITHUB_SHA" >> "$GITHUB_OUTPUT"
    echo "Approved repository preparation: #$pr" >> "$GITHUB_STEP_SUMMARY"
    break
  fi
done
