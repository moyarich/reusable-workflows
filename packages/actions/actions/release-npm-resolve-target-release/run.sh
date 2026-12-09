set -euo pipefail

RELEASE_ARGS=(
  "--package=$ACTION_CONTEXT_1"
  "--mode=$VERSION_MODE"
  "--json"
  "--dry-run"
)

if [ "$VERSION_MODE" != "package-json" ]; then
  RELEASE_ARGS+=("--version=$VERSION_REQUEST")
fi

RELEASE_JSON="$(
  node "$WORKSPACE_TOOLS_BIN/workspace-release.mjs" "${RELEASE_ARGS[@]}"
)"

echo "$RELEASE_JSON" | jq -e '
  type == "object" and
  .operation == "release" and
  .dryRun == true and
  (.package.name | type == "string" and length > 0) and
  (.currentVersion | type == "string" and length > 0) and
  (.nextVersion | type == "string" and length > 0) and
  (.identity.tagName | type == "string" and length > 0) and
  (.identity.releaseName | type == "string" and length > 0)
' >/dev/null

PACKAGE_NAME="$(jq -r '.package.name' <<< "$RELEASE_JSON")"
PACKAGE_SELECTOR="$(jq -r '.package.selector' <<< "$RELEASE_JSON")"
PACKAGE_DIRECTORY="$(jq -r '.package.directory' <<< "$RELEASE_JSON")"
PACKAGE_VERSION="$(jq -r '.nextVersion' <<< "$RELEASE_JSON")"
RELEASE_TAG="$(jq -r '.identity.tagName' <<< "$RELEASE_JSON")"
RELEASE_NAME="$(jq -r '.identity.releaseName' <<< "$RELEASE_JSON")"
CAN_RELEASE="$(jq -r '.canRelease' <<< "$RELEASE_JSON")"

{
  echo "PACKAGE_NAME=$PACKAGE_NAME"
  echo "PACKAGE_SELECTOR=$PACKAGE_SELECTOR"
  echo "PACKAGE_DIRECTORY=$PACKAGE_DIRECTORY"
  echo "PACKAGE_VERSION=$PACKAGE_VERSION"
  echo "RELEASE_TAG=$RELEASE_TAG"
  echo "RELEASE_NAME=$RELEASE_NAME"
} >> "$GITHUB_ENV"

{
  echo "package-name=$PACKAGE_NAME"
  echo "package-selector=$PACKAGE_SELECTOR"
  echo "package-version=$PACKAGE_VERSION"
  echo "status=$(jq -r '.status' <<< "$RELEASE_JSON")"
  echo "can-release=$CAN_RELEASE"
  echo "release-tag=$RELEASE_TAG"
  echo "release-name=$RELEASE_NAME"
  echo "release-notes<<EOF"
  echo "$(jq -r '.changelog // ""' <<< "$RELEASE_JSON")"
  echo "EOF"
  echo "release-json<<EOF"
  echo "$RELEASE_JSON" | jq -c .
  echo "EOF"
} >> "$GITHUB_OUTPUT"

{
  echo "# Package release"
  echo
  echo "## Target resolution"
  echo
  echo "| Setting | Value |"
  echo "| --- | --- |"
  printf '| Repository | `%s` |\n' "$GH_REPO"
  printf '| Package | `%s` |\n' "$PACKAGE_NAME"
  printf '| Package selector | `%s` |\n' "$ACTION_CONTEXT_1"
  printf '| Current version | `%s` |\n' "$(jq -r '.currentVersion' <<< "$RELEASE_JSON")"
  printf '| Version selection | `%s` |\n' "$VERSION_MODE"
  printf '| Version request | `%s` |\n' "${VERSION_REQUEST:-package.json version}"
  printf '| Resolved version | `%s` |\n' "$PACKAGE_VERSION"
  printf '| Git tag | `%s` |\n' "$RELEASE_TAG"
  printf '| GitHub Release | `%s` |\n' "$RELEASE_NAME"
  echo "| Can release | **$CAN_RELEASE** |"
  echo "| Dry run | **$ACTION_CONTEXT_2** |"
  echo

  echo "## Execution plan"
  echo
  VERSION_COMMAND="$(jq -r '
    if .versionCommand == null then
      "none (package.json version is used as-is)"
    else
      ([.versionCommand.command] + .versionCommand.args) | join(" ")
    end
  ' <<< "$RELEASE_JSON")"
  CHANGELOG_SOURCE="$(jq -r '.changelogSource // .changelog.source // "unknown"' <<< "$RELEASE_JSON")"
  printf '| Version command | `%s` |\n' "$VERSION_COMMAND"
  printf '| Release notes source | `%s` |\n' "$CHANGELOG_SOURCE"
  echo
  echo "Files that would change:"
  echo
  jq -r '
    if ((.files // []) | length) == 0 then
      "- none"
    else
      (.files[] | "- `" + . + "`")
    end
  ' <<< "$RELEASE_JSON"
  echo

  MANIFEST_PATH="package.json"
  if [ "$PACKAGE_DIRECTORY" != "." ]; then
    MANIFEST_PATH="$PACKAGE_DIRECTORY/package.json"
  fi

  DESCRIPTION="$(jq -r '.description // ""' "$MANIFEST_PATH")"
  KEYWORDS="$(jq -r '(.keywords // []) | join(", ")' "$MANIFEST_PATH")"
  HOMEPAGE="$(jq -r '.homepage // ""' "$MANIFEST_PATH")"
  BUGS_URL="$(jq -r 'if (.bugs | type) == "object" then (.bugs.url // "") elif (.bugs | type) == "string" then .bugs else "" end' "$MANIFEST_PATH")"
  NODE_ENGINE="$(jq -r '.engines.node // ""' "$MANIFEST_PATH")"
  PACKAGE_FILES="$(jq -r '(.files // []) | join(", ")' "$MANIFEST_PATH")"

  echo "## Package metadata"
  echo
  echo "| Field | Value |"
  echo "| --- | --- |"
  printf '| Description | %s |\n' "${DESCRIPTION:-—}"
  printf '| Keywords | %s |\n' "${KEYWORDS:-—}"
  printf '| Homepage | %s |\n' "${HOMEPAGE:-—}"
  printf '| Bugs | %s |\n' "${BUGS_URL:-—}"
  printf '| Node.js | `%s` |\n' "${NODE_ENGINE:-—}"
  printf '| Published files | `%s` |\n' "${PACKAGE_FILES:-—}"
  echo

  echo "## 1. Release notes generated from commit history"
  echo
  echo "These notes come from the release plan (source: \`$CHANGELOG_SOURCE\`). This source setting is separate from the repository's curated \`CHANGELOG.md\`."
  echo
  CHANGELOG_CONTENT="$(jq -r '.changelog // ""' <<< "$RELEASE_JSON")"
  if [ -n "$CHANGELOG_CONTENT" ]; then
    echo "$CHANGELOG_CONTENT"
  else
    echo "_No release notes were returned by workspace-release._"
  fi
  echo

  echo "## 2. Repository changelog (CHANGELOG.md)"
  echo
  CHANGELOG_PATH="CHANGELOG.md"
  if [ "$PACKAGE_DIRECTORY" != "." ]; then
    CHANGELOG_PATH="$PACKAGE_DIRECTORY/CHANGELOG.md"
  fi
  echo "Repository-maintained release history; displayed independently of the generated release notes above."
  echo
  echo "File: \`$CHANGELOG_PATH\` · Version: \`$PACKAGE_VERSION\`"
  echo
  if [ -f "$CHANGELOG_PATH" ]; then
    CURATED_SECTION="$(awk -v version="$PACKAGE_VERSION" '
      /^## / {
        if (found) exit
        heading=$0
        sub(/^##[[:space:]]+/, "", heading)
        if (heading == version || heading == "[" version "]" || index(heading, "[" version "] ") == 1) found=1
      }
      found { print }
    ' "$CHANGELOG_PATH")"
    if [ -n "$CURATED_SECTION" ]; then
      echo "$CURATED_SECTION"
    else
      echo "_No curated section for this version in the repository changelog._"
    fi
  else
    echo "_No curated changelog file exists at this path._"
  fi
  echo
  echo "## 3. GitHub Release draft"
  echo
  echo "The GitHub-hosted draft is a separate, editable release record. This section shows its **existing saved body**, not the generated release-plan notes or the repository changelog."
  echo
  DRAFT_JSON="$(gh api --paginate --slurp "repos/$GH_REPO/releases?per_page=100" | jq -c --arg tag "$RELEASE_TAG" '[.[][] | select(.tag_name == $tag and .draft == true)] | first // empty')"
  if [ -n "$DRAFT_JSON" ]; then
    DRAFT_URL="$(jq -r '.html_url // ""' <<< "$DRAFT_JSON")"
    DRAFT_BODY="$(jq -r '.body // ""' <<< "$DRAFT_JSON")"
    printf 'Existing draft: [View GitHub Release draft](%s)\n' "$DRAFT_URL"
    echo
    if [ -n "$DRAFT_BODY" ]; then
      echo "$DRAFT_BODY"
    else
      echo "_The existing GitHub Release draft has no body._"
    fi
  else
    echo "_No existing GitHub Release draft matches this package release tag._"
  fi
  echo
  echo "_This is a snapshot taken during package resolution. The subsequent GitHub Release job may create or update the draft._"
  echo
} >> "$GITHUB_STEP_SUMMARY"

if [ "$ACTION_CONTEXT_2" = "false" ] && [ "$CAN_RELEASE" != "true" ]; then
  echo "::error::Resolved target is not releasable: $(jq -r '.reason // "unknown reason"' <<< "$RELEASE_JSON")"
  exit 1
fi
