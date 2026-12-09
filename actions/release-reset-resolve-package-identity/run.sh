set -euo pipefail

PACKAGE="$(workspace-tools recovery-package "$PACKAGE_SELECTOR")"
PACKAGE_DIRECTORY="$(jq -er '.directory' <<< "$PACKAGE")"
PACKAGE_NAME="$(jq -er '.name' <<< "$PACKAGE")"
PACKAGE_VERSION="$(jq -er '.version' <<< "$PACKAGE")"


IDENTITY="$(workspace-tools recovery-identity "$PACKAGE_NAME" "$PACKAGE_DIRECTORY" "$PACKAGE_VERSION" "$CUSTOM_TAG_PREFIX" "$MATCH_MODE" "$EXACT_TAG")"
RELEASE_TAG="$(jq -er '.tag' <<< "$IDENTITY")"
RESET_COMMIT="$(git rev-parse HEAD)"
PREVIOUS_TAG_COMMIT="$(git rev-list -n 1 "$RELEASE_TAG" 2>/dev/null || true)"

REGISTRY_STATE="$(workspace-tools recovery-registry-state "$PACKAGE_NAME" "$PACKAGE_VERSION")"
if ! jq -e '.eligibility.verified == true' <<< "$REGISTRY_STATE" >/dev/null; then
  echo "::error::Unable to establish registry state for $PACKAGE_NAME@$PACKAGE_VERSION."
  exit 1
fi
mapfile -t PUBLISHED_REGISTRIES < <(jq -r '.publishedRegistries[]' <<< "$REGISTRY_STATE")

printf '%s' "$REGISTRY_STATE" | workspace-tools recovery-report reset-registry >> "$GITHUB_STEP_SUMMARY"

if [ "$(jq -r '.eligibility.resetAllowed' <<< "$REGISTRY_STATE")" != true ] && [ "$ACTION_DRY_RUN" = "true" ]; then
  echo "blocked=true" >> "$GITHUB_OUTPUT"
  workspace-tools recovery-report reset-blocked >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi
if [ "$(jq -r '.eligibility.resetAllowed' <<< "$REGISTRY_STATE")" != true ]; then
  echo "::error::$PACKAGE_NAME@$PACKAGE_VERSION is already published to one or more supported registries:"
  printf '::error::%s\n' "${PUBLISHED_REGISTRIES[@]}"
  echo "::error::Reset cannot unpublish a version already distributed through a package registry."
  echo "::error::Publish a newer version instead."
  exit 1
fi

echo "blocked=false" >> "$GITHUB_OUTPUT"

BACKUP_RELEASE="$(
  gh api --paginate --slurp "repos/$ACTION_REPOSITORY/releases?per_page=100" |
    workspace-tools find-canonical-release "$RELEASE_TAG"
)"

BACKUP_ARGS=()
if [ "$ACTION_DRY_RUN" = "true" ]; then BACKUP_ARGS+=(--dry-run); fi
BACKUP="$(printf '%s' "${BACKUP_RELEASE:-null}" | workspace-tools recovery-release-backup "$RELEASE_TAG" reset "${BACKUP_ARGS[@]}")"

DISPOSITION="$(jq -er '.disposition' <<< "$BACKUP")"
if [ "$DISPOSITION" = blocked ]; then
  echo "::error::$RELEASE_TAG is immutable; Reset cannot modify it."
  exit 1
fi

jq -cn \
  --argjson package "$PACKAGE" \
  --argjson identity "$IDENTITY" \
  --argjson backup "$BACKUP" \
  --arg matchMode "$MATCH_MODE" \
  --arg commit "$RESET_COMMIT" \
  --arg previousTagCommit "$PREVIOUS_TAG_COMMIT" \
  '{package: $package, identity: $identity, backup: $backup, matchMode: $matchMode, commit: $commit, previousTagCommit: $previousTagCommit}' |
  workspace-tools recovery-outputs reset >> "$GITHUB_OUTPUT"
