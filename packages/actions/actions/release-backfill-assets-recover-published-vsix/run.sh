set -euo pipefail
mkdir -p "$RUNNER_TEMP/original-release-asset"
node "$(node "$WORKSPACE_TOOLS_RESOLVE" release/recover-vsix)" "$RECOVERY_SOURCE" "$NAME" "$VERSION" "$VARIANT" "$RUNNER_TEMP/original-release-asset/$FILENAME"
