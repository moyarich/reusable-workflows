set -euo pipefail
runtime="$GITHUB_ACTION_PATH/../release"
case "$ARTIFACT_TYPE" in
  npm)
    export CONFIG_FILE="$REGISTRIES_FILE"
    node "$runtime/registry-policy.mjs" "$DEFAULTS_FILE"
    ;;
  browser|vscode)
    export REGISTRY_SELECTION="$SELECTION"
    node "$runtime/extension-registry-policy.mjs" "$ARTIFACT_TYPE" "$DEFAULTS_FILE"
    ;;
  *)
    echo "::error::Unsupported registry artifact type: $ARTIFACT_TYPE"
    exit 1
    ;;
esac
