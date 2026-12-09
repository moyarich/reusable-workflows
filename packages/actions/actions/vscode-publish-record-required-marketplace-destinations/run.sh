export TARGETS="$(jq -c '[.[] | {alias,url,query}]' <<< "$REQUIRED_TARGETS")"
node actions/release/finalize-staged-releases.mjs mark
