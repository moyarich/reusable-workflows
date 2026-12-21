set -euo pipefail
prefix="$RUNNER_TEMP/workspace-tools-consumer"
ready=false
if [[ -n "$CACHE_KEY" && "$CACHE_HIT" == true && -f "$prefix/.workspace-tools-cache-key" ]] &&
   [[ "$(cat "$prefix/.workspace-tools-cache-key")" == "$CACHE_KEY" ]] &&
   [[ -f "$prefix/node_modules/@moyarich/workspace-tools/package.json" ]] &&
   [[ -x "$prefix/node_modules/.bin/workspace-release" ]] &&
   [[ -x "$prefix/node_modules/.bin/workspace-publish" ]] &&
   [[ -x "$prefix/node_modules/.bin/workspace-tools" ]]; then
  ready=true
  echo "Reusing installed Workspace Tools."
else
  # Ignore partial matches and incomplete installations. A cache outage or
  # corrupt entry must not prevent the normal source installation.
  if [[ "$CACHE_HIT" == true ]]; then
    echo "::warning::Workspace Tools cache is incomplete; reinstalling."
  fi
  rm -rf "$prefix"
fi
printf 'ready=%s\n' "$ready" >> "$GITHUB_OUTPUT"

