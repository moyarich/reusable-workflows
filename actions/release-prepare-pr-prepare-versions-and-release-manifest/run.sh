set -euo pipefail
mkdir -p "$RUNNER_TEMP/release-preparation"
args=()
if [[ -n "$CHANGESETS_STATE" ]]; then
  printf '%s\n' "$CHANGESETS_STATE" > "$RUNNER_TEMP/release-preparation/state.json"
  args+=(--changesets-state "$RUNNER_TEMP/release-preparation/state.json")
fi
case "$CHANGELOG_OUTPUT" in
  file|stdout|json) ;;
  *) echo "::error::Invalid changelog-output; expected file, stdout or json"; exit 1 ;;
esac
if [[ "$CHANGELOG" == true || "$CHANGELOG_FROM_GIT" == true || "$CHANGELOG_OUTPUT" != file ]]; then
  if [[ ( "$MODE" != auto && "$MODE" != bump ) || ( "$BUMP" != patch && "$BUMP" != minor && "$BUMP" != major ) ]]; then
    echo "::error::Changelog options require stable Changesets release preparation"
    exit 1
  fi
  [[ "$CHANGELOG" != true ]] || args+=(--changelog)
  [[ "$CHANGELOG_FROM_GIT" != true ]] || args+=(--changelog-from-git)
  args+=(--changelog-output "$CHANGELOG_OUTPUT")
fi
if [[ ( "$MODE" == auto || "$MODE" == bump ) && ( "$BUMP" == patch || "$BUMP" == minor || "$BUMP" == major ) ]]; then
  args+=(--report "$RUNNER_TEMP/release-preparation/report.json")
fi
output="$RUNNER_TEMP/release-preparation/cli-output"
workspace-prepare-release "${args[@]}" \
  --package "$SELECTOR" \
  --version-mode "$MODE" \
  --version-bump "$BUMP" \
  --initial-version "$INITIAL" \
  --exact-version "$EXACT" \
  --write \
  --manifest "$RUNNER_TEMP/release-preparation/manifest.json" > "$output"
case "$CHANGELOG_OUTPUT" in
  stdout) mv "$output" "$RUNNER_TEMP/release-preparation/release-notes.md" ;;
  json) mv "$output" "$RUNNER_TEMP/release-preparation/release-notes.json" ;;
  file) cat "$output" ;;
esac
git diff --check
# Summarize the actual prepared tree, excluding the nested tooling checkout.
node "$(node "$WORKSPACE_TOOLS_RESOLVE" "prepare-release/preparation-summary-cli")"
