#!/usr/bin/env bash
# Source from the caller checkout; only retry read-only requests.
read_release_api() {
  local attempt response status
  for attempt in 1 2 3; do
    if response="$(gh api "$@")"; then
      printf '%s\n' "$response"
      return 0
    else
      status=$?
    fi
    if [[ "$attempt" != 3 ]]; then
      echo "::warning::Release API read failed (gh exit $status, attempt $attempt/3); retrying." >&2
      sleep "$attempt"
    fi
  done
  echo "::error::Release API read failed after 3 attempts (gh exit $status)." >&2
  return "$status"
}

read_canonical_release() {
  local status
  if node .github/reusable-workflows-runtime/actions/release/find-canonical-release.mjs "$@"; then
    return 0
  else
    status=$?
    echo "::error::Canonical release lookup failed (node exit $status)." >&2
    return "$status"
  fi
}
