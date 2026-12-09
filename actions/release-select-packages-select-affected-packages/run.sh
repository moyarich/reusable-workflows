set -euo pipefail
PACKAGES_JSON="$(jq -c '.included' <<< "$PACKAGES_JSON")"

if [ "$EVENT_NAME" = "workflow_dispatch" ]; then
  if [ "$INPUT_PACKAGE" = "all" ]; then
    if [ "$CHANGED_PACKAGES_ONLY" = "true" ]; then
      SELECTED="$(
        PACKAGES_JSON="$PACKAGES_JSON" node "$(node "$WORKSPACE_TOOLS_RESOLVE" release/release-package-selection)"
      )"
    else
      SELECTED="$PACKAGES_JSON"
    fi
  else
    SELECTED="$(
      jq -c --arg selector "$INPUT_PACKAGE" '
        [
          .[] |
          select(.name == $selector or .directory == $selector)
        ]
      ' <<< "$PACKAGES_JSON"
    )"
  fi
else
  # Release Drafter evaluates scoped merged PRs for every package.
  SELECTED="$PACKAGES_JSON"
fi

if [ "$EVENT_NAME" = "workflow_dispatch" ]; then
  case "$VERSION_MODE" in
    auto|bump|package-json|exact)
      ;;
    *)
      echo "::error::Version mode must be auto, bump, package-json, or exact."
      exit 1
      ;;
  esac

  case "$VERSION_BUMP" in
    patch|minor|major|prepatch|preminor|premajor|prerelease)
      ;;
    *)
      echo "::error::Invalid version bump: $VERSION_BUMP"
      exit 1
      ;;
  esac

  if [ "$VERSION_MODE" = "exact" ] && [ -z "$EXACT_VERSION" ]; then
    echo "::error::Exact version is required when version-mode is exact."
    exit 1
  fi

fi

if [ "$EVENT_NAME" = "workflow_dispatch" ] && [ "$INPUT_PACKAGE" != "all" ] && [ "$(jq 'length' <<< "$SELECTED")" -eq 0 ]; then
  echo "::error::Unknown package selector: $INPUT_PACKAGE"
  exit 1
fi

COUNT="$(jq 'length' <<< "$SELECTED")"
MATRIX="$(jq -cn --argjson packages "$SELECTED" '{include: $packages}')"

{
  echo "matrix=$MATRIX"
  echo "count=$COUNT"
  if [ "$COUNT" -gt 0 ]; then
    echo "has-packages=true"
  else
    echo "has-packages=false"
  fi
  echo "version-mode=$VERSION_MODE"
  echo "version-bump=$VERSION_BUMP"
  echo "exact-version=$EXACT_VERSION"
} >> "$GITHUB_OUTPUT"

CANDIDATES="$PACKAGES_JSON" SELECTED="$SELECTED" node --input-type=module <<'NODE'
import { appendFileSync } from "node:fs";
const e = process.env;
const candidates = JSON.parse(e.CANDIDATES);
const selected = JSON.parse(e.SELECTED);
const chosen = new Set(selected.map(p => p.name));
const excluded = candidates.filter(p => !chosen.has(p.name));
const escape = value => String(value ?? "—").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("|", "&#124;").replaceAll("\n", " ").replaceAll("\r", " ");
const filtered = e.EVENT_NAME === "workflow_dispatch" && e.INPUT_PACKAGE === "all" && e.CHANGED_PACKAGES_ONLY === "true";
const policy = filtered ? "Package-scoped Git tags: changed, unpublished or incompatible dependents" : e.EVENT_NAME !== "workflow_dispatch" ? "Native Release Drafter evaluation" : e.INPUT_PACKAGE === "all" ? "All eligible packages" : "Explicit package selection";
const mode = e.VERSION_MODE === "bump" ? "bump: " + e.VERSION_BUMP : e.VERSION_MODE === "exact" ? "exact: " + e.EXACT_VERSION : e.VERSION_MODE;
const lines = ["# Release package selection", "", "**" + selected.length + " of " + candidates.length + " candidates selected**", "", "Policy: " + policy + " · Version mode: " + escape(mode), ""];
if (selected.length) {
  lines.push("| Package | Current manifest version | Directory |", "| --- | --- | --- |");
  for (const p of selected) lines.push("| " + [p.name, p.version, p.directory].map(escape).join(" | ") + " |");
} else lines.push("No packages selected; no package draft jobs are needed.");
if (excluded.length) {
  lines.push("", "<details><summary>Not selected (" + excluded.length + ")</summary>", "", ...excluded.map(p => "- " + escape(p.name)), "", "</details>");
}
appendFileSync(e.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
NODE
