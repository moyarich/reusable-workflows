set -euo pipefail
plan="$(mktemp -d "$RUNNER_TEMP/draft-plan.XXXXXX")"
trap 'rm -rf "$plan"' EXIT
# Authenticate only to GitHub Packages; never send the GitHub token to npmjs.
umask 077
export npm_config_userconfig="$plan/npmrc"
printf '%s\n' '//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}' > "$npm_config_userconfig"
selector="${PACKAGE_NAME:-${TARGET_PATH:-.}}"
if [[ "$TARGET_PATH" == "." && "$PACKAGE_NAME" == root ]]; then
  selector=.
fi
args=()
if [[ -z "$STATE" ]]; then
  args+=(--draft-scope)
fi
if [[ -n "$STATE" ]]; then
  printf '%s\n' "$STATE" > "$plan/state.json"
  args+=(--changesets-state "$plan/state.json")
fi
workspace-prepare-release \
  --package "$selector" --version-mode "$MODE" \
  --version-bump "$BUMP" --initial-version "$INITIAL_VERSION" \
  --manifest "$plan/manifest.json" "${args[@]}"
PLAN_FILE="$plan/manifest.json" node --input-type=module <<'NODE'
import { readFileSync, appendFileSync } from 'node:fs';
const e = process.env;
const { packages } = JSON.parse(readFileSync(e.PLAN_FILE, 'utf8'));
const matches = packages.filter(p =>
  (!e.PACKAGE_NAME || p.name === e.PACKAGE_NAME || (e.PACKAGE_NAME === "root" && e.TARGET_PATH === ".")) &&
  (!e.TARGET_PATH || p.directory === e.TARGET_PATH) &&
  (e.PACKAGE_NAME || e.TARGET_PATH || p.directory === '.')
);
if (matches.length !== 1 || !/^\d+\.\d+\.\d+$/.test(matches[0].version))
  throw Error('Shared release plan must contain exactly one stable target identity');
appendFileSync(e.GITHUB_OUTPUT, 'version=' + matches[0].version + '\n');
NODE
git diff --exit-code
git diff --cached --exit-code
