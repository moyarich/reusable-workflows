set -euo pipefail
mkdir -p "$RUNNER_TEMP/original-release-asset"
node .github/artifact-runtime/actions/release/recover-vsix.mjs "$RECOVERY_SOURCE" "$NAME" "$VERSION" "$VARIANT" "$RUNNER_TEMP/original-release-asset/$FILENAME"
