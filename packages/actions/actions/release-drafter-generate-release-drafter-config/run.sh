set -euo pipefail

GENERATED=".github/release-drafter-generated.yml"

RUNTIME=.github/reusable-workflows-runtime
node "$RUNTIME/actions/release/release-drafter-config.mjs" \
  "$RUNTIME/.github/release-drafter-template.yml" "$GENERATED"

echo "path=$GENERATED" >> "$GITHUB_OUTPUT"
        env:
INPUT_VERSION: $ACTION_CONTEXT_1
GENERATED: .github/release-drafter-generated.yml
