set -euo pipefail
mkdir -p "$RUNNER_TEMP/original-release-asset"
node "$GITHUB_ACTION_PATH/../release/recover-vsix.mjs" "$RECOVERY_SOURCE" "$NAME" "$VERSION" "$VARIANT" "$RUNNER_TEMP/original-release-asset/$FILENAME"
