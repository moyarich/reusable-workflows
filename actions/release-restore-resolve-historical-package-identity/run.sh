set -euo pipefail

if [ -z "$RESTORE_SOURCE" ]; then
  echo "::error::restore-source is required."
  exit 1
fi

RESOLUTION="$(
  workspace-release-identity restore-source --source "$RESTORE_SOURCE" \
    --repository "$GH_REPO" \
    --json
)"

echo "$RESOLUTION" | jq -e '
  type == "object" and
  (.source | type == "string" and length > 0) and
  (.kind | type == "string" and length > 0) and
  (.resolvedKind | type == "string" and length > 0) and
  (.commit | type == "string" and length == 40)
' >/dev/null

RELEASE_COMMIT="$(jq -r '.commit' <<< "$RESOLUTION")"

PACKAGE="$(workspace-tools recovery-package "$PACKAGE_SELECTOR" --commit "$RELEASE_COMMIT")"
PACKAGE_DIRECTORY="$(jq -er '.directory' <<< "$PACKAGE")"
PACKAGE_NAME="$(jq -er '.name' <<< "$PACKAGE")"
PACKAGE_VERSION="$(jq -er '.version' <<< "$PACKAGE")"

IDENTITY="$(workspace-tools recovery-identity "$PACKAGE_NAME" "$PACKAGE_DIRECTORY" "$PACKAGE_VERSION" "$CUSTOM_TAG_PREFIX" "$MATCH_MODE" "$EXACT_TAG")"
RELEASE_TAG="$(jq -er '.tag' <<< "$IDENTITY")"

REGISTRY_STATE="$(workspace-tools recovery-registry-state "$PACKAGE_NAME" "$PACKAGE_VERSION")"
NPM_REGISTRY_STATE="$(jq -er '.npm' <<< "$REGISTRY_STATE")"
GITHUB_REGISTRY_STATE="$(jq -er '.github' <<< "$REGISTRY_STATE")"
if ! jq -e '.eligibility.restoreAllowed == true' <<< "$REGISTRY_STATE" >/dev/null; then
  echo "::error::Unable to verify both registry states; Restore cannot proceed."
  exit 1
fi

ARTIFACT_EQUIVALENCE="not-required"
MATCHED_REGISTRY=""
EQUIVALENCE_RESULTS='[]'
REGISTRY_ARGS=()

if [ "$NPM_REGISTRY_STATE" = "published" ]; then
  REGISTRY_ARGS+=(--registry "https://registry.npmjs.org")
fi

if [ "$GITHUB_REGISTRY_STATE" = "published" ]; then
  REGISTRY_ARGS+=(--registry "https://npm.pkg.github.com")
fi

if [ "${#REGISTRY_ARGS[@]}" -gt 0 ]; then
  EQUIVALENCE="$(
    GH_TOKEN="$GH_TOKEN" workspace-release-identity restore-equivalence --package "$PACKAGE_SELECTOR" \
      --commit "$RELEASE_COMMIT" \
      "${REGISTRY_ARGS[@]}" \
      --json
  )"

  EQUIVALENCE_RESULTS="$(jq -c '.attempts' <<< "$EQUIVALENCE")"
  MATCHED_REGISTRY="$(jq -r '.matchedRegistry // ""' <<< "$EQUIVALENCE")"

  if [ "$(jq -r '.equivalent' <<< "$EQUIVALENCE")" = "true" ]; then
    ARTIFACT_EQUIVALENCE="matched"
  else
    ARTIFACT_EQUIVALENCE="mismatch"
  fi
fi

if [ "$ARTIFACT_EQUIVALENCE" = "mismatch" ]; then
  printf '%s' "$EQUIVALENCE_RESULTS" | workspace-tools recovery-report restore-mismatch >> "$GITHUB_STEP_SUMMARY"

  jq -r '.[] | "Registry: \(.registry)\nError: \(.error // "none")\nDifferences: \((.result.differences // []) | join(", "))"' <<< "$EQUIVALENCE_RESULTS"
  echo "::error::Restore source does not match any published copy of $PACKAGE_NAME@$PACKAGE_VERSION."
  exit 1
fi


TAGS="$(gh api --paginate --slurp "repos/$ACTION_REPOSITORY/tags?per_page=100" | jq -c '[.[][] | .name]')"
RELEASES="$(gh api --paginate --slurp "repos/$ACTION_REPOSITORY/releases?per_page=100")"
SELECTION="$(
  jq -cn --argjson tags "$TAGS" --argjson releases "$RELEASES" '{tags: $tags, releases: $releases}' |
    workspace-tools recovery-release-selection "$RELEASE_TAG" "$MATCH_MODE"
)"
MATCHED_RELEASE_TAG="$(jq -r '.matchedTag' <<< "$SELECTION")"
BACKUP_RELEASE="$(jq -c '.release // empty' <<< "$SELECTION")"

BACKUP_ARGS=()
if [ "$ACTION_DRY_RUN" = "true" ]; then BACKUP_ARGS+=(--dry-run); fi
if [ "$ACTION_SKIP_FINALIZED" = "true" ]; then BACKUP_ARGS+=(--skip-finalized); fi
BACKUP="$(printf '%s' "${BACKUP_RELEASE:-null}" | workspace-tools recovery-release-backup "$RELEASE_TAG" restore "${BACKUP_ARGS[@]}")"

DISPOSITION="$(jq -er '.disposition' <<< "$BACKUP")"
if [ "$DISPOSITION" = blocked ]; then
  echo "::error::$RELEASE_TAG is immutable; Restore cannot modify it."
  exit 1
fi

if [ "$DISPOSITION" = audit-only ]; then
  echo "::notice::$RELEASE_TAG is immutable; audit/skip only."
fi

RESULT="$(jq -cn \
  --argjson package "$PACKAGE" \
  --argjson identity "$IDENTITY" \
  --argjson source "$RESOLUTION" \
  --argjson backup "$BACKUP" \
  --argjson registry "$REGISTRY_STATE" \
  --arg matchedTag "$MATCHED_RELEASE_TAG" \
  --arg status "$ARTIFACT_EQUIVALENCE" \
  --arg matchedRegistry "$MATCHED_REGISTRY" \
  --argjson attempts "$EQUIVALENCE_RESULTS" \
  '{package: $package, identity: $identity, source: $source, backup: $backup, registry: $registry, matchedTag: $matchedTag, status: $status, matchedRegistry: $matchedRegistry, attempts: $attempts}')"
printf '%s' "$RESULT" | workspace-tools recovery-outputs restore >> "$GITHUB_OUTPUT"
printf '%s' "$RESULT" | workspace-tools recovery-report restore >> "$GITHUB_STEP_SUMMARY"
