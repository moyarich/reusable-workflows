set -euo pipefail
cli=.github/reusable-workflows-runtime/actions/release/publication-content.mjs
if [[ ! -f "$CHANGELOG_FILE" ]]; then
  echo "::warning title=Missing changelog::No changelog file found. Add the package or repository changelog and review release notes."
fi
if [[ -n "$EXISTING_DRAFT_ID" ]]; then
  gh api "repos/$GITHUB_REPOSITORY/releases/$EXISTING_DRAFT_ID" | node "$cli"
else
  node "$cli"
fi
if [[ -f "$CHANGELOG_FILE" ]] && ! tail -n +2 "$RUNNER_TEMP/changelog-section.md" | grep -q '[^[:space:]]'; then
  echo "::warning title=Missing versioned changelog data::Add release notes for the selected version to the changelog and review the release content."
fi
