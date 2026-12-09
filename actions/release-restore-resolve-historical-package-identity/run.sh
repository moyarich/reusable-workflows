set -euo pipefail

if [ -z "$RESTORE_SOURCE" ]; then
  echo "::error::restore-source is required."
  exit 1
fi

RESOLUTION="$(
  node "$WORKSPACE_RELEASE_IDENTITY" restore-source --source "$RESTORE_SOURCE" \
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

SOURCE_KIND="$(jq -r '.kind' <<< "$RESOLUTION")"
RESOLVED_SOURCE_KIND="$(jq -r '.resolvedKind' <<< "$RESOLUTION")"
SOURCE_VALUE="$(jq -r '.value' <<< "$RESOLUTION")"
RELEASE_COMMIT="$(jq -r '.commit' <<< "$RESOLUTION")"

if [ "$PACKAGE_SELECTOR" = "." ]; then
  PACKAGE_DIRECTORY="."
  MANIFEST="package.json"
elif [ -f "$PACKAGE_SELECTOR/package.json" ]; then
  PACKAGE_DIRECTORY="${PACKAGE_SELECTOR%/}"
  MANIFEST="$PACKAGE_DIRECTORY/package.json"
else
  MANIFEST="$(
    find . -name package.json -not -path './node_modules/*' -print0 |
      xargs -0 -r jq -r --arg selector "$PACKAGE_SELECTOR" '
        select(.name == $selector) | input_filename
      ' |
      head -n 1
  )"

  if [ -z "$MANIFEST" ]; then
    echo "::error::Unable to resolve package selector: $PACKAGE_SELECTOR"
    exit 1
  fi

  MANIFEST="${MANIFEST#./}"
  PACKAGE_DIRECTORY="${MANIFEST%/package.json}"
fi

MANIFEST_AT_COMMIT="$(git show "${RELEASE_COMMIT}:${MANIFEST}" 2>/dev/null || true)"
if [ -z "$MANIFEST_AT_COMMIT" ]; then
  echo "::error::Package manifest $MANIFEST does not exist at $RELEASE_COMMIT."
  exit 1
fi

PACKAGE_NAME="$(jq -r '.name // empty' <<< "$MANIFEST_AT_COMMIT")"
PACKAGE_VERSION="$(jq -r '.version // empty' <<< "$MANIFEST_AT_COMMIT")"
PACKAGE_REGISTRY="$(jq -r '.publishConfig.registry // "https://registry.npmjs.org"' <<< "$MANIFEST_AT_COMMIT")"

if [ -z "$PACKAGE_NAME" ] || [ -z "$PACKAGE_VERSION" ]; then
  echo "::error::Historical package name/version is missing from $MANIFEST."
  exit 1
fi

if [ "$PACKAGE_DIRECTORY" = "." ]; then
  CHANGELOG_PATH="CHANGELOG.md"
else
  CHANGELOG_PATH="$PACKAGE_DIRECTORY/CHANGELOG.md"
fi
IDENTITY="$(node --input-type=module -e '
  const { resolveRecoveryIdentity } = await import((await import("node:child_process")).execFileSync("node", [process.env.WORKSPACE_TOOLS_RESOLVE, "release-identity/recovery-identity"], { encoding: "utf8" }).trim());
  const [packageName, packageDirectory, version, customTagPrefix, matchMode, exactTag] = process.argv.slice(1);
  console.log(JSON.stringify(resolveRecoveryIdentity({ packageName, packageDirectory, version, customTagPrefix, matchMode, exactTag })));
' "$PACKAGE_NAME" "$PACKAGE_DIRECTORY" "$PACKAGE_VERSION" "$CUSTOM_TAG_PREFIX" "$MATCH_MODE" "$EXACT_TAG")"
TAG_PREFIX="$(jq -er '.tagPrefix' <<< "$IDENTITY")"
RELEASE_TAG="$(jq -er '.tag' <<< "$IDENTITY")"
RELEASE_NAME="$(jq -er '.releaseName' <<< "$IDENTITY")"

NPM_REGISTRY_STATE="unknown"
GITHUB_REGISTRY_STATE="unknown"

for REGISTRY in "https://registry.npmjs.org" "https://npm.pkg.github.com"; do
  REGISTRY_HOST="$(node -e 'console.log(new URL(process.argv[1]).host)' "$REGISTRY")"
  NPMRC="$RUNNER_TEMP/restore-release-${REGISTRY_HOST}.npmrc"
  {
    printf 'registry=%s\n' "$REGISTRY"
    if [[ "$PACKAGE_NAME" == @*/* ]]; then
      printf '%s:registry=%s\n' "${PACKAGE_NAME%%/*}" "$REGISTRY"
    fi
    if [ "$REGISTRY_HOST" = "npm.pkg.github.com" ]; then
      printf '//%s/:_authToken=%s\n' "$REGISTRY_HOST" "$GH_TOKEN"
    fi
  } > "$NPMRC"

  REGISTRY_OUTPUT="$(
    NPM_CONFIG_USERCONFIG="$NPMRC" npm view "$PACKAGE_NAME@$PACKAGE_VERSION" version --registry "$REGISTRY" --prefix "$RUNNER_TEMP" 2>&1
  )" && REGISTRY_STATUS=published || REGISTRY_STATUS=unknown

  if [ "$REGISTRY_STATUS" != "published" ] &&
     grep -Eq 'E404|404 Not Found|No match found|is not in this registry' <<< "$REGISTRY_OUTPUT"; then
    REGISTRY_STATUS=missing
  fi

  case "$REGISTRY_HOST" in
    registry.npmjs.org)
      NPM_REGISTRY_STATE="$REGISTRY_STATUS"
      ;;
    npm.pkg.github.com)
      GITHUB_REGISTRY_STATE="$REGISTRY_STATUS"
      ;;
  esac
done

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
    GH_TOKEN="$GH_TOKEN" node "$WORKSPACE_RELEASE_IDENTITY" restore-equivalence --package "$PACKAGE_SELECTOR" \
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
  {
    echo
    echo "## Artifact equivalence"
    echo
    echo "The candidate commit does not reproduce any published registry copy."
    echo
    echo
    echo '~~~json'
    jq '.' <<< "$EQUIVALENCE_RESULTS"
    echo '~~~'
  } >> "$GITHUB_STEP_SUMMARY"

  jq -r '.[] | "Registry: \(.registry)\nError: \(.error // "none")\nDifferences: \((.result.differences // []) | join(", "))"' <<< "$EQUIVALENCE_RESULTS"
  echo "::error::Restore source does not match any published copy of $PACKAGE_NAME@$PACKAGE_VERSION."
  exit 1
fi

RELEASE_QUERY="$RELEASE_TAG"

TAGS="$(
  gh api --paginate "repos/$ACTION_REPOSITORY/tags?per_page=100" --jq '.[].name'
)"
RELEASE_TAGS="$(
  gh api --paginate "repos/$ACTION_REPOSITORY/releases?per_page=100" --jq '.[].tag_name'
)"
CANDIDATES="$(
  {
    printf '%s\n' "$TAGS"
    printf '%s\n' "$RELEASE_TAGS"
  } | sed '/^$/d' | sort -u
)"

if [ "$MATCH_MODE" = "exact" ]; then
  MATCHED_RELEASE_TAG="$(
    printf '%s\n' "$CANDIDATES" | grep -Fx -- "$RELEASE_QUERY" || true
  )"

  if [ -z "$MATCHED_RELEASE_TAG" ]; then
    echo "::error::Exact release tag not found: $RELEASE_QUERY"
    exit 1
  fi
else
  MATCHED_RELEASE_TAG="$(printf '%s\n' "$CANDIDATES" | grep -Fx -- "$RELEASE_TAG" || true)"
fi

BACKUP_RELEASE=""
if [ -n "$MATCHED_RELEASE_TAG" ]; then
  BACKUP_RELEASE="$(
    gh api --paginate --slurp "repos/$ACTION_REPOSITORY/releases?per_page=100" |
      jq -c --arg tag "$MATCHED_RELEASE_TAG" '
        [.[][] | select(.tag_name == $tag)]
        | sort_by(.updated_at // .created_at)
        | last // empty
      '
  )"
fi

AUDIT_FINALIZED=false
BACKUP_RELEASE_ID=""
BACKUP_BODY_BASE64=""
BACKUP_UPDATED_AT=""
DRAFT_SEED_SHA=""
SUGGESTED_SEED_SHA="$RELEASE_COMMIT"

if [ -n "$BACKUP_RELEASE" ]; then
  BACKUP_RELEASE_ID="$(jq -r '.id' <<< "$BACKUP_RELEASE")"
  BACKUP_UPDATED_AT="$(jq -r '.updated_at // .created_at // ""' <<< "$BACKUP_RELEASE")"
  BACKUP_BODY="$(jq -r '.body // ""' <<< "$BACKUP_RELEASE")"
  BACKUP_BODY_BASE64="$(printf '%s' "$BACKUP_BODY" | base64 -w 0)"
  DRAFT_SEED_SHA="$(
    sed -n 's/.*release-draft-sync:seed-sha=\([^ ]*\).*/\1/p' <<< "$BACKUP_BODY" |
      head -n 1
  )"

  if [ "$(jq -r '.immutable // false' <<< "$BACKUP_RELEASE")" = "true" ]; then
    if [ "$ACTION_DRY_RUN" = "true" ] || [ "$ACTION_SKIP_FINALIZED" = "true" ]; then
      AUDIT_FINALIZED=true
      echo "::notice::$RELEASE_TAG is immutable; audit/skip only, no release assets or tags will be changed."
    else
      echo "::error::$RELEASE_TAG is immutable. Restore cannot delete or move its release assets or tag."
      exit 1
    fi
  fi
fi

{
  echo "name=$PACKAGE_NAME"
  echo "package-version=$PACKAGE_VERSION"
  echo "directory=$PACKAGE_DIRECTORY"
  echo "tag=$RELEASE_TAG"
  echo "release-name=$RELEASE_NAME"
  echo "release-query=$RELEASE_QUERY"
  echo "matched-release-tag=$MATCHED_RELEASE_TAG"
  echo "changelog=$CHANGELOG_PATH"
  echo "tag-prefix=$TAG_PREFIX"
  echo "release-commit=$RELEASE_COMMIT"
  echo "restore-source=$RESTORE_SOURCE"
  echo "restore-source-kind=$SOURCE_KIND"
  echo "resolved-source-kind=$RESOLVED_SOURCE_KIND"
  echo "audit-finalized=$AUDIT_FINALIZED"
  echo "backup-release-id=$BACKUP_RELEASE_ID"
  echo "backup-body-base64=$BACKUP_BODY_BASE64"
  echo "backup-updated-at=$BACKUP_UPDATED_AT"
  echo "draft-seed-sha=$DRAFT_SEED_SHA"
  echo "suggested-seed-sha=$SUGGESTED_SEED_SHA"
  echo "configured-registry=$PACKAGE_REGISTRY"
  echo "npm-registry-state=$NPM_REGISTRY_STATE"
  echo "github-registry-state=$GITHUB_REGISTRY_STATE"
  echo "artifact-equivalence=$ARTIFACT_EQUIVALENCE"
  echo "matched-registry=$MATCHED_REGISTRY"
  echo "equivalence-results=$EQUIVALENCE_RESULTS"
} >> "$GITHUB_OUTPUT"

{
  echo "# Restore release"
  echo
  echo "| Setting | Value |"
  echo "| --- | --- |"
  printf '| Package | `%s` |\n' "$PACKAGE_NAME"
  printf '| Version | `%s` |\n' "$PACKAGE_VERSION"
  printf '| Canonical release tag | `%s` |\n' "$RELEASE_TAG"
  printf '| Matched existing tag | `%s` |\n' "${MATCHED_RELEASE_TAG:-none}"
  printf '| Source kind | `%s` |\n' "$SOURCE_KIND"
  printf '| Resolved source kind | `%s` |\n' "$RESOLVED_SOURCE_KIND"
  printf '| Source value | `%s` |\n' "$SOURCE_VALUE"
  printf '| Resolved restore commit | `%s` |\n' "$RELEASE_COMMIT"
  printf '| Existing release backup | `%s` |\n' "${BACKUP_RELEASE_ID:-none}"
  printf '| Finalized release (audit only) | `%s` |\n' "$AUDIT_FINALIZED"
  printf '| Existing draft seed SHA | `%s` |\n' "${DRAFT_SEED_SHA:-none}"
  printf '| Suggested manual seed SHA | `%s` |\n' "$SUGGESTED_SEED_SHA"
  printf '| Configured package registry | `%s` |\n' "$PACKAGE_REGISTRY"
  echo
  echo "## Registry publication state"
  echo
  echo "| Registry | State |"
  echo "| --- | --- |"
  printf '| npmjs.org | **%s** |\n' "$NPM_REGISTRY_STATE"
  printf '| GitHub Packages | **%s** |\n' "$GITHUB_REGISTRY_STATE"
  echo
  echo "## Artifact equivalence"
  echo
  printf 'Status: **%s**\n\n' "$ARTIFACT_EQUIVALENCE"
  if [ "$ARTIFACT_EQUIVALENCE" = "matched" ]; then
    printf 'Matched published copy: `%s`\n\n' "$MATCHED_REGISTRY"
  elif [ "$ARTIFACT_EQUIVALENCE" = "not-required" ]; then
    echo "No supported registry contains this exact version, so published-artifact equivalence is not required."
    echo
  fi
  if [ "$EQUIVALENCE_RESULTS" != "[]" ]; then
    echo '~~~json'
    jq '.' <<< "$EQUIVALENCE_RESULTS"
    echo '~~~'
  fi
} >> "$GITHUB_STEP_SUMMARY"
