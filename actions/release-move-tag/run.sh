set -euo pipefail
if [ -z "$RELEASE_TAG" ] || ! [[ "$RELEASE_COMMIT" =~ ^[[:xdigit:]]{40}$ ]]; then
  echo "::error::An exact tag and full 40-character commit SHA are required."
  exit 1
fi
if ! git cat-file -e "${RELEASE_COMMIT}^{commit}" 2>/dev/null; then
  echo "::error::Commit not found: $RELEASE_COMMIT"
  exit 1
fi
if [ "$REQUIRE_BRANCH_HEAD" = "true" ] && [ "$(git rev-parse HEAD)" != "$RELEASE_COMMIT" ]; then
  echo "::error::Target branch moved since resolution; refusing to move $RELEASE_TAG."
  exit 1
fi
gh api --paginate --slurp "repos/$GH_REPO/releases?per_page=100" |
  workspace-tools recovery-mutation-guard "$RELEASE_TAG" --require-draft >/dev/null
PREVIOUS="$(git rev-parse "refs/tags/$RELEASE_TAG^{commit}" 2>/dev/null || true)"
{
  echo "## Release tag"
  echo
  echo "| Setting | Value |"
  echo "| --- | --- |"
  printf '| Tag | `%s` |\n' "$RELEASE_TAG"
  printf '| Previous commit | `%s` |\n' "${PREVIOUS:-missing}"
  printf '| Requested commit | `%s` |\n' "$RELEASE_COMMIT"
  printf '| Dry run | **%s** |\n' "$DRY_RUN"
} >> "$GITHUB_STEP_SUMMARY"
if [ "$DRY_RUN" = "true" ]; then
  echo "Preview only. No tag changes were made."
  exit 0
fi
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
gh api --paginate --slurp "repos/$GH_REPO/releases?per_page=100" |
  workspace-tools recovery-mutation-guard "$RELEASE_TAG" --require-draft >/dev/null
EXPECTED_REF="$(git rev-parse --verify "refs/tags/$RELEASE_TAG" 2>/dev/null || true)"
git push --force-with-lease="refs/tags/$RELEASE_TAG:$EXPECTED_REF" origin "${RELEASE_COMMIT}:refs/tags/${RELEASE_TAG}"
