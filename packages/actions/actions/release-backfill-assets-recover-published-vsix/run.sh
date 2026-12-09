set -euo pipefail
mkdir -p "$RUNNER_TEMP/original-release-asset"
workspace-tools recover-vsix "$RECOVERY_SOURCE" "$NAME" "$VERSION" "$VARIANT" "$RUNNER_TEMP/original-release-asset/$FILENAME"
