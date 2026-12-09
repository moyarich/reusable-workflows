set -euo pipefail
if [ -z "$RESOLVED_VERSION" ] && [ -z "$RELEASE_TAG_INPUT" ]; then
  echo "::error::Cannot match an existing draft without a resolved version or explicit tag."
  exit 1
fi
EXPECTED_TAG="$NATIVE_TAG"
RELEASES="$(gh api --paginate --slurp "repos/$GH_REPO/releases?per_page=100")"
CANONICAL="$(node .github/reusable-workflows-runtime/actions/release/find-canonical-release.mjs "$EXPECTED_TAG" <<< "$RELEASES")"
EXISTING="$(jq -c 'select(.draft == true)' <<< "$CANONICAL")"
# An old opaque draft without canonical metadata cannot safely be adopted.
# Block competing records with the same release name instead of creating a duplicate.
legacy="$(jq -c --arg name "$NATIVE_NAME" --arg id "$(jq -r '.id // empty' <<< "$EXISTING")" '[.[][] | select(.draft and (.tag_name | startswith("untagged-")) and .name == $name and (.id | tostring) != $id)]' <<< "$RELEASES")"
if [ "$(jq length <<< "$legacy")" != "0" ]; then
  echo "::error::Unresolved competing draft(s) for $EXPECTED_TAG: $(jq -r 'map(.id | tostring) | join(", ")' <<< "$legacy"). Reconcile draft identity metadata before retrying."
  exit 1
fi

EXISTING_BODY_FILE="$RUNNER_TEMP/existing-release-body.md"
: > "$EXISTING_BODY_FILE"

EXISTING_ID=""
EXISTING_URL=""
EXISTING_TAG=""
EXISTING_UPDATED_AT=""
SEED_SHA=""

if [ -n "$EXISTING" ]; then
  EXISTING_ID="$(jq -r '.id' <<< "$EXISTING")"
  EXISTING_URL="$(jq -r '.html_url' <<< "$EXISTING")"
  EXISTING_TAG="$(jq -r '.tag_name' <<< "$EXISTING")"
  EXISTING_UPDATED_AT="$(jq -r '.updated_at // .created_at // ""' <<< "$EXISTING")"
  jq -r '.body // ""' <<< "$EXISTING" > "$EXISTING_BODY_FILE"

  SEED_SHA="$(
    sed -n 's/.*release-draft-sync:seed-sha=\([^ ]*\).*/\1/p; s/^seed-sha=\(.*\)$/\1/p'                 "$EXISTING_BODY_FILE" |
      head -n 1
  )"

  # Existing unmarked drafts are authoritative. Establish a migration
  # baseline from the draft's last update so historical PRs are not
  # replayed, while PRs merged after that draft state can append.
  if [ -z "$SEED_SHA" ]; then
    if [ -n "$EXISTING_UPDATED_AT" ]; then
      SEED_SHA="$(git rev-list -1 --before="$EXISTING_UPDATED_AT" HEAD)"
    fi

    if [ -z "$SEED_SHA" ]; then
      SEED_SHA="$(git rev-parse HEAD^ 2>/dev/null || git rev-parse HEAD)"
    fi
  fi
elif [ -n "$SEED_BODY_BASE64" ]; then
  printf '%s' "$SEED_BODY_BASE64" | base64 --decode > "$EXISTING_BODY_FILE"

  SEED_SHA="$(
    sed -n 's/.*release-draft-sync:seed-sha=\([^ ]*\).*/\1/p; s/^seed-sha=\(.*\)$/\1/p' "$EXISTING_BODY_FILE" |
      head -n 1
  )"

  if [ -z "$SEED_SHA" ] && [ -n "$SEED_UPDATED_AT" ]; then
    SEED_SHA="$(git rev-list -1 --before="$SEED_UPDATED_AT" HEAD)"
  fi

  if [ -z "$SEED_SHA" ]; then
    SEED_SHA="$(git rev-parse HEAD^ 2>/dev/null || git rev-parse HEAD)"
  fi
fi


{
  echo "expected-tag=$EXPECTED_TAG"
  echo "existing-id=$EXISTING_ID"
  echo "existing-url=$EXISTING_URL"
  echo "existing-tag=$EXISTING_TAG"
  echo "existing-body-file=$EXISTING_BODY_FILE"
  echo "seed-sha=$SEED_SHA"
} >> "$GITHUB_OUTPUT"
