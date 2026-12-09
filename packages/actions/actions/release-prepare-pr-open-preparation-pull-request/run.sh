set -euo pipefail
branch="release/prepare-$GITHUB_RUN_ID"
pr_cli="$(node "$WORKSPACE_TOOLS_RESOLVE" "prepare-release/preparation-pr-operations-cli")"
node "$pr_cli" branch "$branch"
# Subsequent commits on this branch are normal development changes.
git add -u
# Stage new changelogs explicitly; never stage the tooling checkout or temp files.
while IFS= read -r -d '' file; do
  case "$file" in
    .release-tools/*) ;;
    CHANGELOG.md|*/CHANGELOG.md) git add -- "$file" ;;
  esac
done < <(git ls-files --others --exclude-standard -z)
# Review eligibility is independent of the presence of a version diff.
# Stable Changesets plans already carry verified publication state.
# For package-json, verify the declared versions against the registry.
node "$(node "$WORKSPACE_TOOLS_RESOLVE" "prepare-release/package-review-selection-cli")"
review_count="$(node -p 'JSON.parse(require("fs").readFileSync(process.env.RUNNER_TEMP + "/release-preparation/review-selection.json", "utf8")).length')"
if git diff --cached --quiet && [[ "$CREATE_PR_WITHOUT_VERSION_CHANGES" != true ]] && { [[ "$review_count" == 0 ]] || [[ "$MODE" != package-json && ! -f "$RUNNER_TEMP/release-preparation/report.json" ]]; }; then
  echo "::notice title=No release changes::No eligible release review or staged file changes."
  printf '\n### Result\n\nNo eligible release review or staged file changes. No pull request created.\n' >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi
if git diff --cached --quiet; then
  # GitHub needs a real file difference for an editable review PR.
  # Keep selection in the PR body; this marker is informational only.
  mkdir -p .github
  printf '# Release review\n\nPreparation run: %s (attempt %s)\nPrepared at: %s\n' "$GITHUB_RUN_ID" "$GITHUB_RUN_ATTEMPT" "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" > .github/release-review.md
  git add -- .github/release-review.md
fi
node "$pr_cli" push "$branch" "release: prepare selected workspace versions"
node "$(node "$WORKSPACE_TOOLS_RESOLVE" "prepare-release/package-review-body-cli")"
node "$pr_cli" open "$branch" "release: prepare packages"
pr="$(gh pr list --head "$branch" --base "$BASE" --state open --json number --jq '.[0].number')"
echo "number=$pr" >> "$GITHUB_OUTPUT"
printf '\n### Result\n\nReview PR: [%s#%s](%s/%s/pull/%s)\n' "$GITHUB_REPOSITORY" "$pr" "$GITHUB_SERVER_URL" "$GITHUB_REPOSITORY" "$pr" >> "$GITHUB_STEP_SUMMARY"
