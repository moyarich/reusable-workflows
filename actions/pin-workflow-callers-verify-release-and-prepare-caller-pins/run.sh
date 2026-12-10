set -euo pipefail
workspace-tools workflow-release-pin "$RELEASE_TAG" .github/workflows write | tee "$RUNNER_TEMP/workflow-pin.json"
git diff --check
{
  echo '## Canonical workflow pin preview'
  echo
  echo 'Verified release and resolved commit:'
  echo
  echo '~~~json'
  cat "$RUNNER_TEMP/workflow-pin.json"
  echo '~~~'
  echo
  echo 'Changed files:'
  echo '~~~'
  git diff --stat
  echo '~~~'
} >> "$GITHUB_STEP_SUMMARY"
