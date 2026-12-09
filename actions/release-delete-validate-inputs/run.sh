set -euo pipefail

if [ -z "$TAG_QUERY" ]; then
  echo "::error::Release tag search text must not be empty."
  exit 1
fi
