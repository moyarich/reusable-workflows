{
  echo "# Delete release and tag"
  echo
  echo "| Setting | Value |"
  echo "| --- | --- |"
  printf '| Repository | `%s` |\n' "$GH_REPO"
  printf '| Dry run | **%s** |\n' "$DRY_RUN"
  printf '| Search | `%s` |\n' "$TAG_QUERY"
  printf '| Resolved tag | `%s` |\n' "${SUMMARY_TAG:-none}"
  printf '| Match count | `%s` |\n' "${SUMMARY_MATCH_COUNT:-0}"
  printf '| Git tag existed | **%s** |\n' "${SUMMARY_TAG_EXISTS:-false}"
  printf '| Previous tag SHA | `%s` |\n' "${SUMMARY_SHA:-none}"
  printf '| GitHub Release existed | **%s** |\n' "${SUMMARY_RELEASE_EXISTS:-false}"
  printf '| GitHub Release ID | `%s` |\n' "${SUMMARY_RELEASE_ID:-none}"
  printf '| Attached release assets | `%s` |\n' "${SUMMARY_RELEASE_ASSETS:-0}"

  if [ "$DRY_RUN" = "true" ]; then
    echo "| Cleanup | **preview only** |"
    echo "| Verification | **not applicable** |"
  else
    echo "| Cleanup requested | **${DELETE_RESULT:-not needed}** |"
    echo "| Cleanup verified | **${VERIFY_RESULT:-not needed}** |"
  fi

  if [ "${SUMMARY_RELEASE_DRAFT}" = true ] && [ "${VERIFY_RESULT}" = true ]; then
    echo "| Drafts removed | 1 |"
  else
    echo "| Drafts removed | 0 |"
  fi
  echo "| Result | **${JOB_RESULT}** |"
} >> "$GITHUB_STEP_SUMMARY"
