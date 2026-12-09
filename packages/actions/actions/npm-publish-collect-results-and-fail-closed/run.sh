set -euo pipefail
files=()
while IFS= read -r -d '' file; do files+=("$file"); done < <(find "$RUNNER_TEMP/registry-results" -name result.json -print0)
[ "${#files[@]}" -gt 0 ] || { echo "::error::No registry results"; exit 1; }
result="$(node --input-type=module -e '
  import { readFileSync } from "node:fs";
  const { aggregateRegistryResults } = await import((await import("node:child_process")).execFileSync("node", [process.env.WORKSPACE_TOOLS_RESOLVE, "release-publication/registry-results"], { encoding: "utf8" }).trim());
  const results = process.argv.slice(1).map((file) => JSON.parse(readFileSync(file, "utf8")));
  console.log(JSON.stringify(aggregateRegistryResults(JSON.parse(process.env.EXPECTED), results)));
' "${files[@]}")"
if [ "$MATRIX_RESULT" != success ] || [ "$(jq -r '.status' <<< "$result")" = failed ]; then
  echo "::error::One or more registry jobs failed or did not report"
  exit 1
fi
can_publish="$(jq -r '.canPublish' <<< "$result")"
if [ "$DRY_RUN" != true ] && [ "$can_publish" != true ]; then
  echo "::error::Required registry publication did not complete"
  exit 1
fi
status="$(if [ "$can_publish" != true ]; then echo blocked; elif [ "$DRY_RUN" = true ]; then echo preview; else jq -r '.status' <<< "$result"; fi)"
{
  echo "publish-status=$status"
  echo "can-publish=$can_publish"
  echo "fully-published=$(jq -r '.fullyPublished' <<< "$result")"
  echo "result-json=$result"
} >> "$GITHUB_OUTPUT"
echo "## Registry publication results" >> "$GITHUB_STEP_SUMMARY"
jq -r '.registries[] | "- \(.registryAlias): \(.status) — \(.reason // "")"' <<< "$result" >> "$GITHUB_STEP_SUMMARY"
if [ "$(jq '.unverifiedExistingAliases | length' <<< "$result")" -gt 0 ]; then
  echo "Existing versions skipped without matching checksum evidence; GitHub finalization independently verifies required destinations." >> "$GITHUB_STEP_SUMMARY"
fi
if [ "$(jq -r '.status' <<< "$result")" = staged ]; then
  echo "::notice::npm publication is staged; GitHub Release awaits npm approval."
  echo "### GitHub Release pending" >> "$GITHUB_STEP_SUMMARY"
  echo "Approve the staged package on npm. The scheduled staged-release finalizer (if installed) verifies publication automatically; otherwise rerun Publish." >> "$GITHUB_STEP_SUMMARY"
fi
