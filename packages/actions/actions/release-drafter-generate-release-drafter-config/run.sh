set -euo pipefail

export INPUT_VERSION="$ACTION_VERSION"
GENERATED=".github/release-drafter-generated.yml"

RUNTIME=.github/reusable-workflows-runtime
node "$GITHUB_ACTION_PATH/../release/release-drafter-config.mjs" \
  "$RUNTIME/.github/release-drafter-template.yml" "$GENERATED"

echo "path=$GENERATED" >> "$GITHUB_OUTPUT"
