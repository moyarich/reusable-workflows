set -euo pipefail
ENCODED_TAG="$(jq -rn --arg value "$RELEASE_TAG" '$value | @uri')"
RELEASE_REF="repos/$GITHUB_REPOSITORY/git/refs/tags/$ENCODED_TAG"
RELEASES_API="repos/$GITHUB_REPOSITORY/releases"
RELEASE="$(gh api --paginate --slurp "$RELEASES_API?per_page=100" |
  workspace-tools recovery-mutation-guard "$RELEASE_TAG" "$RELEASE_ID")"
IS_DRAFT="$(jq -r 'if . == null then "missing" else .draft end' <<< "$RELEASE")"

if [ "$DRY_RUN" = "true" ]; then
  echo "::notice::Preview: $RELEASE_TAG release state=$IS_DRAFT; ensure a draft and remove its version tag."
  exit 0
fi

if [ "$IS_DRAFT" = "false" ]; then
  COMPETING="$(gh api --paginate --slurp "$RELEASES_API?per_page=100" |
    jq -c '[.[][] | select(.draft)]' |
    workspace-tools find-canonical-release "$RELEASE_TAG")"
  if [ -n "$COMPETING" ]; then
    echo "::error::A matching draft already exists; reset cannot safely recreate this release."
    exit 1
  fi
  # GitHub has no direct published -> draft transition. Recreate
  # the mutable release, retaining its title and notes.
  ORIGINAL_NAME="$(jq -r '.name // ""' <<< "$RELEASE")"
  ORIGINAL_BODY="$(jq -r '.body // ""' <<< "$RELEASE")"
  ORIGINAL_PRERELEASE="$(jq -r '.prerelease' <<< "$RELEASE")"
  gh api --method DELETE "$RELEASES_API/$RELEASE_ID"
  gh api --method POST "$RELEASES_API" \
    -f tag_name="$RELEASE_TAG" \
    -f name="$ORIGINAL_NAME" \
    -f body="$ORIGINAL_BODY" \
    -F prerelease="$ORIGINAL_PRERELEASE" \
    -F draft=true >/dev/null
elif [ "$IS_DRAFT" = "missing" ]; then
  echo "::notice::No existing GitHub Release to unpublish for $RELEASE_TAG."
else
  echo "::notice::$RELEASE_TAG is already a draft."
fi

# Reset deliberately removes the package's version tag, unlike
# Restore which moves that tag to a selected historical commit.
# Recheck the release after recreation and immediately before tag deletion.
gh api --paginate --slurp "$RELEASES_API?per_page=100" |
  workspace-tools recovery-mutation-guard "$RELEASE_TAG" --require-draft >/dev/null
REF_ERROR="$(mktemp)"
trap 'rm -f "$REF_ERROR"' EXIT
if gh api "$RELEASE_REF" >/dev/null 2>"$REF_ERROR"; then
  gh api --method DELETE "$RELEASE_REF"
elif ! grep -Eq '\(HTTP 404\)
echo "::notice::Reset complete: release is draft (when present), and $RELEASE_TAG is absent."
 "$REF_ERROR"; then
  echo "::error::Cannot verify version tag $RELEASE_TAG before Reset."
  exit 1
fi
if gh api "$RELEASE_REF" >/dev/null 2>"$REF_ERROR"; then
  echo "::error::Version tag $RELEASE_TAG still exists after Reset."
  exit 1
elif ! grep -Eq '\(HTTP 404\)
echo "::notice::Reset complete: release is draft (when present), and $RELEASE_TAG is absent."
 "$REF_ERROR"; then
  echo "::error::Cannot verify version tag $RELEASE_TAG after Reset."
  exit 1
fi
echo "::notice::Reset complete: release is draft (when present), and $RELEASE_TAG is absent."
