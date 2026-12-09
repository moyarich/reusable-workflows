set -euo pipefail
case "$ARTIFACT_TYPE" in
  npm)
    export CONFIG_FILE="$REGISTRIES_FILE"
    node "$(node "$WORKSPACE_TOOLS_RESOLVE" release/registry-policy)" "$DEFAULTS_FILE"
    ;;
  browser|vscode)
    export REGISTRY_SELECTION="$SELECTION"
    node "$(node "$WORKSPACE_TOOLS_RESOLVE" release/extension-registry-policy)" "$ARTIFACT_TYPE" "$DEFAULTS_FILE"
    ;;
  *)
    echo "::error::Unsupported registry artifact type: $ARTIFACT_TYPE"
    exit 1
    ;;
esac
