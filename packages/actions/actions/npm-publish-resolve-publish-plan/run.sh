set -euo pipefail

case "$VERSION_MODE" in
  package-json|exact)
    ;;
  *)
    echo "::error::Version mode must be package-json or exact."
    exit 1
    ;;
esac

if [ "$VERSION_MODE" = "exact" ] && [ -z "$EXACT_VERSION" ]; then
  echo "::error::Exact version is required when version-mode is exact."
  exit 1
fi

publish_identity() {
  node --experimental-strip-types --input-type=module -e '
    const { releaseIdentity } = await import((await import("node:child_process")).execFileSync("node", [process.env.WORKSPACE_TOOLS_RESOLVE, "release-identity/release-identity"], { encoding: "utf8" }).trim());
    const [name, directory, version] = process.argv.slice(1);
    console.log(JSON.stringify(releaseIdentity({ directory, manifest: { name, version } }, version, "package-name")));
  ' "$1" "$2" "$3"
}

REQUESTED_VERSION=""
if [ "$VERSION_MODE" = "exact" ]; then
  REQUESTED_VERSION="$EXACT_VERSION"
fi

PLAN_REGISTRY="$EFFECTIVE_REGISTRY"
if [ "$PLAN_REGISTRY" = all ]; then PLAN_REGISTRY="$(jq -r '.[0].registry' <<< "$REGISTRIES_JSON")"; fi
PLAN_URL="$(jq -er '.[0].url' <<< "$REGISTRIES_JSON")"
plan_source="$(jq -r '.[0].tokenSource' <<< "$REGISTRIES_JSON")"
case "$plan_source" in
  npm-token) plan_token="$BASE_NPM_TOKEN" ;;
  github-token) plan_token="$BASE_GITHUB_TOKEN" ;;
  custom-registry-token) plan_token="$BASE_CUSTOM_TOKEN" ;;
  *) plan_token="" ;;
esac
# The CLI selects credentials by backend; use only the selected target token.
export _CUSTOM_REGISTRY_TOKEN="" _NPM_TOKEN="" _GITHUB_TOKEN=""
case "$PLAN_REGISTRY" in
  npm) export _NPM_TOKEN="$plan_token" ;;
  github) export _GITHUB_TOKEN="$plan_token" ;;
  custom) export _CUSTOM_REGISTRY_TOKEN="$plan_token" ;;
esac
PLAN_ARGS=(
  "--package=$PACKAGE_SELECTOR"
  --registry="$PLAN_REGISTRY"
  --list
  --json
)

if [ "$PLAN_REGISTRY" = custom ]; then PLAN_ARGS+=(--registry-url="$PLAN_URL"); fi
if [ -n "$ACTION_CONTEXT_1" ]; then
  PLAN_ARGS+=(--tag="$ACTION_CONTEXT_1")
fi

PLAN_ROOT="$GITHUB_WORKSPACE"
PLAN_WORKTREE=""

if [ -n "$REQUESTED_VERSION" ]; then
  if [ "$PACKAGE_SELECTOR" = "." ]; then
    MANIFEST="package.json"
  elif [ -f "$PACKAGE_SELECTOR/package.json" ]; then
    MANIFEST="${PACKAGE_SELECTOR%/}/package.json"
  else
    MANIFEST="$(
      find . -name package.json -not -path './node_modules/*' -print0 |
        xargs -0 -r jq -r --arg selector "$PACKAGE_SELECTOR" '
          select(.name == $selector) | input_filename
        ' |
        head -n 1
    )"
    MANIFEST="${MANIFEST#./}"
  fi

  if [ -z "${MANIFEST:-}" ] || [ ! -f "$MANIFEST" ]; then
    echo "::error::Unable to resolve package selector: $PACKAGE_SELECTOR"
    exit 1
  fi

  PACKAGE_NAME="$(jq -r '.name // empty' "$MANIFEST")"
  PACKAGE_DIRECTORY="${MANIFEST%/package.json}"

  if [ "$PACKAGE_DIRECTORY" = "$MANIFEST" ]; then
    PACKAGE_DIRECTORY="."
  fi

  # Release drafts and immutable tags use the npm package name,
  # independently of the workspace directory or root location.
  REQUESTED_IDENTITY="$(publish_identity "$PACKAGE_NAME" "$PACKAGE_DIRECTORY" "$REQUESTED_VERSION")"
  REQUESTED_RELEASE_TAG="$(jq -er '.tagName' <<< "$REQUESTED_IDENTITY")"

  RELEASE_COMMIT="$(git rev-list -n 1 "$REQUESTED_RELEASE_TAG" 2>/dev/null || true)"
  if [ -z "$RELEASE_COMMIT" ]; then
    echo "::error::Requested release tag does not exist: $REQUESTED_RELEASE_TAG"
    exit 1
  fi

  if [ -n "$RELEASE_COMMIT" ]; then
    PLAN_WORKTREE="$RUNNER_TEMP/npm-publish-plan-source"
    rm -rf "$PLAN_WORKTREE"
    git worktree add --detach "$PLAN_WORKTREE" "$RELEASE_COMMIT"
    PLAN_ROOT="$PLAN_WORKTREE"
  fi
fi

cleanup_plan_worktree() {
  if [ -n "$PLAN_WORKTREE" ]; then
    git worktree remove --force "$PLAN_WORKTREE" >/dev/null 2>&1 || true
  fi
}
trap cleanup_plan_worktree EXIT

PLAN="$(
  cd "$PLAN_ROOT"
  # Override scoped registry routing at environment precedence, without
  # changing the install registry used by the rest of the job.
  plan_scope="$(jq -r '.name // empty' "$PACKAGE_SELECTOR/package.json" 2>/dev/null || true)"
  if [[ -z "$plan_scope" ]]; then
    plan_scope="$(npm query .workspace --json | jq -r --arg selector "$PACKAGE_SELECTOR" '.[] | select(.name == $selector or .location == $selector) | .name' | head -n 1)"
  fi
  if [[ "$PACKAGE_SELECTOR" == @* ]]; then plan_scope="$PACKAGE_SELECTOR"; fi
  if [[ "$plan_scope" != @* ]]; then plan_scope="$INSTALL_REGISTRY_SCOPE"; fi
  plan_scope="${plan_scope%%/*}"
  npm_env=("npm_config_registry=$PLAN_URL" "NODE_AUTH_TOKEN=$plan_token")
  if [[ "$INSTALL_REGISTRY_SCOPE" == @* ]]; then npm_env+=("npm_config_$INSTALL_REGISTRY_SCOPE:registry=$PLAN_URL"); fi
  if [[ "$plan_scope" == @* ]]; then npm_env+=("npm_config_$plan_scope:registry=$PLAN_URL"); fi
  env "${npm_env[@]}" node "$WORKSPACE_TOOLS_BIN/workspace-publish.mjs" "${PLAN_ARGS[@]}"
)"

cleanup_plan_worktree
trap - EXIT

echo "$PLAN" | jq -e '
  type == "object" and
  (.packages | type == "array" and length >= 1) and
  (.packages[0].name | type == "string" and length > 0) and
  (.packages[0].version | type == "string" and length > 0) and
  (.packages[0].releaseIdentity.tagName | type == "string" and length > 0) and
  (.packages[0].releaseIdentity.releaseName | type == "string" and length > 0)
' >/dev/null

PACKAGE_VERSION="$(jq -r '.packages[0].version' <<< "$PLAN")"
REQUESTED_DIST_TAG="$ACTION_CONTEXT_1"
SUGGESTED_DIST_TAG="$(jq -r '.suggestedTag // .packages[0].suggestedTag // "latest"' <<< "$PLAN")"
RESOLVED_DIST_TAG="${REQUESTED_DIST_TAG:-$SUGGESTED_DIST_TAG}"

if [ -n "$RESOLVED_DIST_TAG" ] && ! [[ "$RESOLVED_DIST_TAG" =~ ^[A-Za-z][A-Za-z0-9._-]*$ ]]; then
  echo "::error::Invalid npm distribution tag: $RESOLVED_DIST_TAG"
  exit 1
fi

if [ -z "$RESOLVED_DIST_TAG" ]; then
  echo "::error::Unable to resolve an npm distribution tag."
  exit 1
fi

{
  echo "name=$(jq -r '.packages[0].name' <<< "$PLAN")"
  echo "version=$PACKAGE_VERSION"
  # Publication uses manifest-name scope even when a legacy plan uses directory scope.
  PACKAGE_NAME="$(jq -r '.packages[0].name' <<< "$PLAN")"
  PACKAGE_DIRECTORY="$(jq -er '.packages[0].releaseIdentity.packageDirectory' <<< "$PLAN")"
  IDENTITY="$(publish_identity "$PACKAGE_NAME" "$PACKAGE_DIRECTORY" "$PACKAGE_VERSION")"
  RELEASE_TAG="$(jq -er '.tagName' <<< "$IDENTITY")"
  echo "release-tag=$RELEASE_TAG"
  echo "release-name=$(jq -er '.releaseName' <<< "$IDENTITY")"
  # Use one unique artifact namespace per npm package and version.
  # All nested reusable publishing calls share the same Actions run.
  ARTIFACT_KEY="$(printf '%s' "$PACKAGE_NAME@$PACKAGE_VERSION" | sha256sum | cut -c 1-24)"
  echo "artifact-key=$ARTIFACT_KEY"
  RELEASE_COMMIT="$(git rev-list -n 1 "$RELEASE_TAG" 2>/dev/null || true)"
  echo "release-commit=$RELEASE_COMMIT"
  echo "distribution-tag=$RESOLVED_DIST_TAG"
  echo "suggested-distribution-tag=$SUGGESTED_DIST_TAG"
  echo "plan-json<<EOF"
  echo "$PLAN" | jq -c .
  echo "EOF"
} >> "$GITHUB_OUTPUT"
