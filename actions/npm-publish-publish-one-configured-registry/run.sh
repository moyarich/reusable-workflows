set -euo pipefail
shopt -s nullglob
files=("$RUNNER_TEMP"/npm-artifact/*.tgz)
[ "${#files[@]}" -eq 1 ] || { echo "::error::Expected exactly one canonical npm artifact"; exit 1; }
token="$REGISTRY_TOKEN"
npmrc="$(mktemp)"
trap 'rm -f "$npmrc"' EXIT
url_origin="$(node -e 'let u=new URL(process.argv[1]);if(u.protocol!=="https:")process.exit(1);console.log("//"+u.host+(u.pathname.endsWith("/")?u.pathname.slice(0,-1):u.pathname)+"/")' "$REGISTRY_URL")"
if [ -n "$token" ]; then
  printf '%s:_authToken=%s\n' "$url_origin" "$token" > "$npmrc"
  chmod 600 "$npmrc"
fi
report_blocked() {
  local reason="$1"
  echo "::warning title=Cannot publish to $REGISTRY_ALIAS::$reason"
  echo "🔴 **Cannot publish to $REGISTRY_ALIAS:** $reason" >> "$GITHUB_STEP_SUMMARY"
  echo "status=blocked" >> "$GITHUB_OUTPUT"
  echo "reason=$reason" >> "$GITHUB_OUTPUT"
}
# Never republish an existing version; npm and GitHub Packages
# treat versions as immutable. Report a warning and skip this target.
pkg_name="$EXPECTED_PACKAGE_NAME"
pkg_version="$EXPECTED_PACKAGE_VERSION"
if ! registry_state="$(node "$(node "$WORKSPACE_TOOLS_RESOLVE" release/check-npm-publication)" "$pkg_name" "$pkg_version" "${files[0]}")"; then
  echo "::error::Cannot verify the canonical artifact or inspect $pkg_name@$pkg_version on $REGISTRY_ALIAS."
  exit 1
fi
# Use the target registry for scoped packages as well as unscoped ones.
printf 'registry=%s\n' "$REGISTRY_URL" >> "$npmrc"
if [[ "$pkg_name" == @*/* ]]; then
  printf '%s:registry=%s\n' "${pkg_name%%/*}" "$REGISTRY_URL" >> "$npmrc"
fi
if [ "$registry_state" != missing ]; then
  reason="version $pkg_version already published"
  case "$registry_state" in
    unverified) reason="$reason (registry checksum unavailable; existing artifact not verified)" ;;
    different) reason="$reason (checksum differs from canonical tarball; existing artifact left unchanged)" ;;
    identical) reason="$reason (identical canonical tarball)" ;;
    *) echo "::error::Unexpected registry check result"; exit 1 ;;
  esac
  echo "::warning title=Already published: $pkg_name@$pkg_version ($REGISTRY_ALIAS)::$reason; skipping registry publication."
  echo "⚠️ **$REGISTRY_ALIAS:** $pkg_name@$pkg_version skipped — $reason." >> "$GITHUB_STEP_SUMMARY"
  echo "status=skipped" >> "$GITHUB_OUTPUT"
  echo "evidence=$registry_state" >> "$GITHUB_OUTPUT"
  echo "reason=$reason" >> "$GITHUB_OUTPUT"
  exit 0
fi
# npm's trusted publishing requires a matching publisher configuration
# on npmjs.com and Actions OIDC. Tokens remain supported for other registries.
npm_oidc=false
if [ "$REGISTRY_URL" = "https://registry.npmjs.org" ] && [ -n "${ACTIONS_ID_TOKEN_REQUEST_URL:-}" ]; then
  npm_oidc=true
fi
if [ -z "$token" ] && [ "$npm_oidc" != true ]; then
  if [ "$DRY_RUN" = "true" ]; then
    report_blocked "credential unavailable ($SOURCE_NAME); configure npm trusted publishing or a valid registry token"
    exit 0
  fi
  echo "::error::Missing credential for $REGISTRY_ALIAS ($SOURCE_NAME); configure npm trusted publishing or a valid registry token."
  exit 1
fi
if [ "$DRY_RUN" = "true" ]; then
  echo "status=preview" >> "$GITHUB_OUTPUT"
  echo "✅ **$REGISTRY_ALIAS:** version $pkg_version not published; credentials or OIDC present (no registry mutation)." >> "$GITHUB_STEP_SUMMARY"
else
  if [ "$REGISTRY_URL" = "https://registry.npmjs.org" ]; then
    # Staging defers two-factor authentication to the maintainer's approval.
    npm_version="$(npm --version)"
    node -e 'const [major,minor]=process.argv[1].split(".").map(Number);if(major < 11 || (major === 11 && minor < 15))process.exit(1)' "$npm_version" || {
      echo "::error::npm stage publish requires npm >= 11.15.0; got $npm_version."
      exit 1
    }
    args=(stage publish "${files[0]}" --registry="$REGISTRY_URL" --userconfig="$npmrc" --access=public)
    if [ -n "$DIST_TAG" ]; then args+=(--tag="$DIST_TAG"); fi
    # npm's stage endpoint can report an existing immutable version
    # even when the registry lookup reported it missing. Treat ONLY that
    # explicit E409 response as a no-op; preserve genuine failures.
    stage_log="$(mktemp)"
    if npm "${args[@]}" >"$stage_log" 2>&1; then
      cat "$stage_log"
    elif grep -Eq 'npm error code E409|npm ERR! code E409' "$stage_log" &&
         grep -Fq "Cannot stage previously published version \"$pkg_version\"" "$stage_log"; then
      cat "$stage_log"
      reason="version $pkg_version previously published; npm staging returned E409"
      echo "::warning title=Already published: $pkg_name@$pkg_version (npmjs.org)::$reason; skipping staging."
      echo "npmjs.org: $pkg_name@$pkg_version skipped — $reason." >> "$GITHUB_STEP_SUMMARY"
      echo "status=skipped" >> "$GITHUB_OUTPUT"
      echo "evidence=unverified" >> "$GITHUB_OUTPUT"
      echo "reason=$reason" >> "$GITHUB_OUTPUT"
      rm -f "$stage_log"
      exit 0
    else
      cat "$stage_log"
      rm -f "$stage_log"
      echo "::error::Could not stage $pkg_name@$pkg_version on npmjs.org. Check package access and npm credentials/trusted publisher settings."
      exit 1
    fi
    rm -f "$stage_log"
    echo "status=staged" >> "$GITHUB_OUTPUT"
    echo "reason=staged on npmjs.org; manual 2FA approval required" >> "$GITHUB_OUTPUT"
    echo "::notice title=npmjs.org staged::$pkg_name@$pkg_version staged; approve in npmjs.com Staged Packages using 2FA."
    echo "npmjs.org: $pkg_name@$pkg_version staged, pending maintainer approval with 2FA." >> "$GITHUB_STEP_SUMMARY"
  else
    args=(publish "${files[0]}" --registry="$REGISTRY_URL" --userconfig="$npmrc" --access=public)
    if [ -n "$DIST_TAG" ]; then args+=(--tag="$DIST_TAG"); fi
    npm "${args[@]}" || {
      echo "::error::Registry $REGISTRY_ALIAS rejected publishing $pkg_name@$pkg_version."
      exit 1
    }
    echo "status=success" >> "$GITHUB_OUTPUT"
  fi
fi
