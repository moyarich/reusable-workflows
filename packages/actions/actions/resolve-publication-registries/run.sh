set -euo pipefail
case "$ARTIFACT_TYPE" in
  npm)
    export CONFIG_FILE="$REGISTRIES_FILE"
    workspace-tools registry-policy "$DEFAULTS_FILE"
    ;;
  browser|vscode)
    export REGISTRY_SELECTION="$SELECTION"
    workspace-tools extension-registry-policy "$ARTIFACT_TYPE" "$DEFAULTS_FILE"
    ;;
  *)
    echo "::error::Unsupported registry artifact type: $ARTIFACT_TYPE"
    exit 1
    ;;
esac
