set -euo pipefail
node "$(node "$WORKSPACE_TOOLS_RESOLVE" release/bulk-publish-plan)"
