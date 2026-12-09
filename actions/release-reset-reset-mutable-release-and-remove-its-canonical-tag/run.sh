set -euo pipefail
RELEASE_REF="repos/$GITHUB_REPOSITORY/git/refs/tags/$RELEASE_TAG"
RELEASES_API="repos/$GITHUB_REPOSITORY/releases"
if [ -n "$RELEASE_ID" ]; then
  RELEASE="$(gh api "$RELEASES_API/$RELEASE_ID")"
  if [ "$(jq -r '.immutable // false' <<< "$RELEASE")" = "true" ]; then
    echo "::error::$RELEASE_TAG is immutable; Reset cannot delete its associated version tag."
    exit 1
  fi
  IS_DRAFT="$(jq -r '.draft' <<< "$RELEASE")"
else
  IS_DRAFT=missing
fi

if [ "$DRY_RUN" = "true" ]; then
  echo "::notice::Preview: $RELEASE_TAG release state=$IS_DRAFT; ensure a draft and remove its version tag."
  exit 0
fi

if [ "$IS_DRAFT" = "false" ]; then
  COMPETING="$(gh api --paginate --slurp "$RELEASES_API?per_page=100" |
    jq -c '[.[][] | select(.draft)]' |
    node "$(node "$WORKSPACE_TOOLS_RESOLVE" release/find-canonical-release)" "$RELEASE_TAG")"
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
if gh api "$RELEASE_REF" >/dev/null 2>&1; then
  gh api --method DELETE "$RELEASE_REF"
fi
if gh api "$RELEASE_REF" >/dev/null 2>&1; then
  echo "::error::Version tag $RELEASE_TAG still exists after Reset."
  exit 1
fi
echo "::notice::Reset complete: release is draft (when present), and $RELEASE_TAG is absent."
