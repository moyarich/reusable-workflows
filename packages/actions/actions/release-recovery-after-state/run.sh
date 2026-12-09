set -euo pipefail
{
  if [ "$OPERATION" = reset ]; then
    echo "# Release reset · Verified state"
  else
    echo "## After recovery"
  fi
  echo
  if [ -z "$RELEASE_TAG" ]; then
    echo "Recovery target was not resolved; no after-state can be verified."
    jq -n '{tag:null,tag_state:"unknown",release_state:"unknown",release:null}' > after.json
    exit 0
  fi
  RELEASE_STATUS=unknown
  RELEASE=""
  if gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/releases?per_page=100" > "$RUNNER_TEMP/after-releases.json"; then
    MATCHING_RELEASES="$(jq -c --arg tag "$RELEASE_TAG" '[.[][] | select(.tag_name == $tag)]' "$RUNNER_TEMP/after-releases.json")"
    if [ "$(jq length <<< "$MATCHING_RELEASES")" -gt 1 ]; then
      echo "::warning::Several release records share $RELEASE_TAG; after-state is ambiguous."
    else
      RELEASE="$(jq -c 'first // empty' <<< "$MATCHING_RELEASES")"
      RELEASE_STATUS="$([ -n "$RELEASE" ] && echo present || echo absent)"
    fi
  else
    echo "::warning::Unable to fetch after-state releases."
  fi
  TAG_STATUS=unknown
  TAG_SHA=""
  ENCODED_TAG="$(jq -rn --arg value "$RELEASE_TAG" '$value | @uri')"
  if gh api "repos/$GITHUB_REPOSITORY/git/ref/tags/$ENCODED_TAG" > "$RUNNER_TEMP/after-tag-response" 2>"$RUNNER_TEMP/after-tag-error"; then
    if TAG_SHA="$(jq -er '.object.sha | select(type == "string" and test("^[a-fA-F0-9]{40}$"))' "$RUNNER_TEMP/after-tag-response")"; then
      TAG_STATUS=present
    else
      TAG_SHA=""
      echo "::warning::After-state tag response has no valid object SHA."
    fi
  elif grep -Eq '\(HTTP 404\)$' "$RUNNER_TEMP/after-tag-error"; then
    TAG_STATUS=absent
  else
    echo "::warning::Unable to fetch after-state tag."
  fi
  echo "| Field | Value |"
  echo "| --- | --- |"
  printf '| Canonical tag | `%s` |\n' "$RELEASE_TAG"
  printf '| Tag lookup | `%s` |\n' "$TAG_STATUS"
  if [ "$TAG_STATUS" = present ]; then printf '| Tag object SHA | `%s` |\n' "${TAG_SHA:-unknown}"; fi
  if [ -n "$RELEASE" ]; then
    printf '| Release ID | `%s` |\n' "$(jq -r '.id' <<< "$RELEASE")"
    printf '| Release state | `%s` |\n' "$(jq -r 'if .draft then "draft" else "published" end' <<< "$RELEASE")"
    printf '| Immutable | `%s` |\n' "$(jq -r '.immutable // false' <<< "$RELEASE")"
    printf '| Title | %s |\n' "$(jq -r '.name // "" | gsub("[\\r\\n|]"; " ")' <<< "$RELEASE")"
  else
    printf '| Release lookup | `%s` |\n' "$RELEASE_STATUS"
  fi
  echo
  if [ "$DRY_RUN" = "true" ]; then
    echo "Dry-run: this is an unchanged-state audit, not proof of a recovery mutation."
  elif [ "$RESOLVE_RESULT" != "success" ]; then
    echo "Recovery failed during resolution; after-state recorded for diagnosis."
  else
    echo "After-state independently queried from GitHub. Original state is retained in the before-state audit artifact."
  fi
} >> "$GITHUB_STEP_SUMMARY"
if [ -n "$RELEASE_TAG" ]; then
  jq -n --arg tag "$RELEASE_TAG" --arg tagState "${TAG_STATUS:-unknown}" --arg tagSha "${TAG_SHA:-}" --arg releaseState "${RELEASE_STATUS:-unknown}" --argjson release "${RELEASE:-null}" '{tag:$tag,tag_state:$tagState,tag_sha:$tagSha,release_state:$releaseState,release:$release}' > after.json
else
  jq -n '{tag:null,tag_state:"unknown",release_state:"unknown",release:null}' > after.json
fi
if [ "${TAG_STATUS:-unknown}" = unknown ] || [ "${RELEASE_STATUS:-unknown}" = unknown ]; then
  echo "::warning::After-state is not fully verifiable using GitHub API."
fi
