set -euo pipefail

PACKAGE="$(workspace-tools recovery-package "$PACKAGE_SELECTOR")"
PACKAGE_DIRECTORY="$(jq -er '.directory' <<< "$PACKAGE")"
PACKAGE_NAME="$(jq -er '.name' <<< "$PACKAGE")"
PACKAGE_VERSION="$(jq -er '.version' <<< "$PACKAGE")"
CHANGELOG_PATH="$(jq -er '.changelogPath' <<< "$PACKAGE")"


IDENTITY="$(workspace-tools recovery-identity "$PACKAGE_NAME" "$PACKAGE_DIRECTORY" "$PACKAGE_VERSION" "$CUSTOM_TAG_PREFIX" "$MATCH_MODE" "$EXACT_TAG")"
TAG_PREFIX="$(jq -er '.tagPrefix' <<< "$IDENTITY")"
RELEASE_TAG="$(jq -er '.tag' <<< "$IDENTITY")"
RELEASE_NAME="$(jq -er '.releaseName' <<< "$IDENTITY")"
RESET_COMMIT="$(git rev-parse HEAD)"
PREVIOUS_TAG_COMMIT="$(git rev-list -n 1 "$RELEASE_TAG" 2>/dev/null || true)"

REGISTRY_STATE="$(workspace-tools recovery-registry-state "$PACKAGE_NAME" "$PACKAGE_VERSION")"
NPM_REGISTRY_STATE="$(jq -er '.npm' <<< "$REGISTRY_STATE")"
GITHUB_REGISTRY_STATE="$(jq -er '.github' <<< "$REGISTRY_STATE")"
if ! jq -e '.eligibility.verified == true' <<< "$REGISTRY_STATE" >/dev/null; then
  echo "::error::Unable to establish registry state for $PACKAGE_NAME@$PACKAGE_VERSION."
  exit 1
fi
mapfile -t PUBLISHED_REGISTRIES < <(jq -r '.publishedRegistries[]' <<< "$REGISTRY_STATE")

{
  echo "# Registry publication state"
  echo
  echo "| Registry | State | Reset action |"
  echo "| --- | --- | --- |"
  printf '| npmjs.org | **%s** | %s |\n' "$NPM_REGISTRY_STATE" "$([ "$NPM_REGISTRY_STATE" = "published" ] && echo "block" || echo "eligible")"
  printf '| GitHub Packages | **%s** | %s |\n' "$GITHUB_REGISTRY_STATE" "$([ "$GITHUB_REGISTRY_STATE" = "published" ] && echo "block" || echo "eligible")"
  echo
} >> "$GITHUB_STEP_SUMMARY"

if [ "$(jq -r '.eligibility.resetAllowed' <<< "$REGISTRY_STATE")" != true ] && [ "$ACTION_DRY_RUN" = "true" ]; then
  echo "blocked=true" >> "$GITHUB_OUTPUT"
  {
    echo "## Reset preview blocked"
    echo
    echo "This package version is already published. Reset is prohibited."
    echo "No release, Git tag, or registry state was changed."
    echo "Restore can repair a published version only from its original source."
  } >> "$GITHUB_STEP_SUMMARY"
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
BACKUP_RELEASE_ID="$(jq -r '.releaseId' <<< "$BACKUP")"
BACKUP_BODY_BASE64="$(jq -r '.bodyBase64' <<< "$BACKUP")"
BACKUP_UPDATED_AT="$(jq -r '.updatedAt' <<< "$BACKUP")"
DISPOSITION="$(jq -er '.disposition' <<< "$BACKUP")"
if [ "$DISPOSITION" = blocked ]; then
  echo "::error::$RELEASE_TAG is immutable; Reset cannot modify it."
  exit 1
fi

if [ "$MATCH_MODE" = exact ]; then
  RELEASE_QUERY="$RELEASE_TAG"
else
  RELEASE_QUERY="$PACKAGE_VERSION"
fi

{
  echo "name=$PACKAGE_NAME"
  echo "package-version=$PACKAGE_VERSION"
  echo "directory=$PACKAGE_DIRECTORY"
  echo "tag=$RELEASE_TAG"
  echo "release-name=$RELEASE_NAME"
  echo "release-query=$RELEASE_QUERY"
  echo "changelog=$CHANGELOG_PATH"
  echo "tag-prefix=$TAG_PREFIX"
  echo "reset-commit=$RESET_COMMIT"
  echo "previous-tag-commit=$PREVIOUS_TAG_COMMIT"
  echo "backup-release-id=$BACKUP_RELEASE_ID"
  echo "backup-body-base64=$BACKUP_BODY_BASE64"
  echo "backup-updated-at=$BACKUP_UPDATED_AT"
} >> "$GITHUB_OUTPUT"
