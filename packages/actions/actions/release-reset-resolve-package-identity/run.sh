set -euo pipefail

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

PACKAGE_NAME="$(jq -r '.name // empty' "$MANIFEST")"
PACKAGE_VERSION="$(jq -r '.version // empty' "$MANIFEST")"

# Reset must account for every registry supported by Publish, not only
# publishConfig.registry. A version published to either registry is immutable.
PUBLISH_REGISTRIES=(
  "https://registry.npmjs.org"
  "https://npm.pkg.github.com"
)

if [ -z "$PACKAGE_NAME" ] || [ -z "$PACKAGE_VERSION" ]; then
  echo "::error::Package name/version is missing from $MANIFEST."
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
RESET_COMMIT="$(git rev-parse HEAD)"
PREVIOUS_TAG_COMMIT="$(git rev-list -n 1 "$RELEASE_TAG" 2>/dev/null || true)"

PUBLISHED_REGISTRIES=()
NPM_REGISTRY_STATE="missing"
GITHUB_REGISTRY_STATE="missing"

for REGISTRY in "${PUBLISH_REGISTRIES[@]}"; do
  REGISTRY_HOST="$(node -e 'console.log(new URL(process.argv[1]).host)' "$REGISTRY")"
  NPMRC="$RUNNER_TEMP/reset-release-${REGISTRY_HOST}.npmrc"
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
  )" && REGISTRY_STATUS=published || REGISTRY_STATUS=missing

  case "$REGISTRY_HOST" in
    registry.npmjs.org)
      NPM_REGISTRY_STATE="$REGISTRY_STATUS"
      ;;
    npm.pkg.github.com)
      GITHUB_REGISTRY_STATE="$REGISTRY_STATUS"
      ;;
  esac

  if [ "$REGISTRY_STATUS" = "published" ]; then
    PUBLISHED_REGISTRIES+=("$REGISTRY")
    continue
  fi

  if ! grep -Eq 'E404|404 Not Found|No match found|is not in this registry' <<< "$REGISTRY_OUTPUT"; then
    echo "::error::Unable to establish registry state for $PACKAGE_NAME@$PACKAGE_VERSION at $REGISTRY."
    printf '%s\n' "$REGISTRY_OUTPUT"
    exit 1
  fi
done

{
  echo "# Registry publication state"
  echo
  echo "| Registry | State | Reset action |"
  echo "| --- | --- | --- |"
  printf '| npmjs.org | **%s** | %s |\n' "$NPM_REGISTRY_STATE" "$([ "$NPM_REGISTRY_STATE" = "published" ] && echo "block" || echo "eligible")"
  printf '| GitHub Packages | **%s** | %s |\n' "$GITHUB_REGISTRY_STATE" "$([ "$GITHUB_REGISTRY_STATE" = "published" ] && echo "block" || echo "eligible")"
  echo
} >> "$GITHUB_STEP_SUMMARY"

if [ "${#PUBLISHED_REGISTRIES[@]}" -gt 0 ] && [ "$ACTION_CONTEXT_1" = "true" ]; then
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
if [ "${#PUBLISHED_REGISTRIES[@]}" -gt 0 ]; then
  echo "::error::$PACKAGE_NAME@$PACKAGE_VERSION is already published to one or more supported registries:"
  printf '::error::%s\n' "${PUBLISHED_REGISTRIES[@]}"
  echo "::error::Reset cannot unpublish a version already distributed through a package registry."
  echo "::error::Publish a newer version instead."
  exit 1
fi

echo "blocked=false" >> "$GITHUB_OUTPUT"

BACKUP_RELEASE="$(
  gh api --paginate --slurp "repos/$ACTION_CONTEXT_2/releases?per_page=100" |
    node .github/reusable-workflows-runtime/actions/release/find-canonical-release.mjs "$RELEASE_TAG"
)"

BACKUP_RELEASE_ID=""
BACKUP_BODY_BASE64=""
BACKUP_UPDATED_AT=""

if [ -n "$BACKUP_RELEASE" ]; then
  BACKUP_RELEASE_ID="$(jq -r '.id' <<< "$BACKUP_RELEASE")"
  BACKUP_UPDATED_AT="$(jq -r '.updated_at // .created_at // ""' <<< "$BACKUP_RELEASE")"
  BACKUP_BODY_BASE64="$(jq -r '.body // ""' <<< "$BACKUP_RELEASE" | base64 -w 0)"

  if [ "$(jq -r '.immutable // false' <<< "$BACKUP_RELEASE")" = "true" ]; then
    echo "::error::$RELEASE_TAG is immutable; Reset cannot unpublish it."
    exit 1
  fi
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
