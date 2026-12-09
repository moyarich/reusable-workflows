set -euo pipefail
args=( "--directory=$SCAN_DIRECTORY" --json )
[ "$ACTION_CONTEXT_1" = "true" ] && args+=(--workspaces)
[ "$ACTION_CONTEXT_2" = "true" ] && args+=(--include-root-package)
[ "$ACTION_CONTEXT_3" = "true" ] && args+=(--include-private)
[ "$ACTION_CONTEXT_4" = "true" ] && args+=(--require-publish-config)
[ "$ACTION_CONTEXT_5" = "true" ] && args+=(--require-test-script)
[ "$ACTION_CONTEXT_6" = "true" ] && args+=(--require-build-script)

report="$(node "$BIN_DIR/discover-packages.mjs" "${args[@]}")"
packages="$(jq -c '.included' <<<"$report")"
matrix="$(jq -cn --argjson packages "$packages" '{include:$packages}')"
count="$(jq '.included | length' <<<"$report")"
if [ "$ACTION_CONTEXT_7" = "true" ]; then
REPORT_JSON="$report" python3 - <<'PY'
import html
import json
import os

report = json.loads(os.environ["REPORT_JSON"])
included, filtered = report["included"], report["filtered"]
packages = included + [entry["package"] for entry in filtered]
def cell(value):
    return html.escape(str(value), quote=False).replace("|", "&#124;").replace("\n", " ").replace("\r", " ").replace("`", "&#96;").replace("[", "&#91;").replace("]", "&#93;")
def flag(key):
    return os.environ[key] == "true"
def access(pkg):
    if pkg.get("private"):
        return "Private"
    return pkg.get("access") or "Not explicit"
def scripts(pkg):
    return ", ".join(label for key, label in (("hasBuild", "build"), ("hasTest", "test")) if pkg.get(key)) or "—"
def reasons(pkg):
    return [label for condition, label in (
        (pkg.get("private") and not flag("INCLUDE_PRIVATE"), "Private"),
        (flag("REQUIRE_CONFIG") and not pkg.get("hasPublishConfig"), "No publishConfig"),
        (flag("REQUIRE_BUILD") and not pkg.get("hasBuild"), "No build script"),
        (flag("REQUIRE_TEST") and not pkg.get("hasTest"), "No test script"),
    ) if condition]
def manifest(pkg):
    return "package.json" if pkg["directory"] == "." else pkg["directory"] + "/package.json"
mode = "Declared workspaces" if flag("DISCOVERY_MODE") else "Directory: " + cell(os.environ["SCAN_DIRECTORY"])
filters = [label for key, label in (("REQUIRE_CONFIG", "publishConfig"), ("REQUIRE_BUILD", "build script"), ("REQUIRE_TEST", "test script")) if flag(key)]
rows = [
    "# Package discovery report", "",
    f"**{len(included)} included · {len(filtered)} excluded · {len(packages)} discovered**", "",
    f"Source: {mode} · Root: {'requested' if flag('INCLUDE_ROOT') else 'not requested'} · Private packages: {'allowed' if flag('INCLUDE_PRIVATE') else 'excluded'}",
    "Required: " + (", ".join(filters) or "None"), "",
    f"Static npm eligibility: {sum(bool(p.get('publishable')) for p in packages)} eligible · {sum(bool(p.get('private')) for p in packages)} private. Registry access is not checked.", "",
]
if included:
    rows += ["## Included packages", "", "| Package | Version | Manifest | Access | Scripts |", "| --- | --- | --- | --- | --- |"]
    for pkg in included:
        rows.append("| " + " | ".join(map(cell, (pkg["name"], pkg["version"], manifest(pkg), access(pkg), scripts(pkg)))) + " |")
else:
    rows += ["**No packages matched.** Review the exclusion reasons below." if filtered else "**No package manifests discovered.** Check the scan directory or declared workspaces."]
if filtered:
    rows += ["", "## Excluded packages", "", "| Package | Manifest | Exclusion reason |", "| --- | --- | --- |"]
    for entry in filtered:
        pkg = entry["package"]
        why = reasons(pkg) or list(dict.fromkeys(entry.get("reasons", [])))
        rows.append("| " + " | ".join(map(cell, (pkg["name"], manifest(pkg), "; ".join(why)))) + " |")
    rows += ["", "Exclusions are filter results, not errors. Private packages may be intentionally non-publishable."]
scoped = [p["name"] for p in included if p.get("scoped") and not p.get("private") and p.get("access") != "public"]
if scoped:
    rows += ["", "<details><summary>Publishing guidance (" + str(len(scoped)) + " scoped packages without explicit public access)</summary>", "", "If public npm publication is intended, configure publishConfig.access or pass --access public. Restricted access may be intentional.", "", *["- " + cell(name) for name in scoped], "", "</details>"]
with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf8") as output:
    output.write("\n".join(rows) + "\n")
PY
fi

{
  echo "packages=$report"
  echo "matrix=$matrix"
  echo "count=$count"
  if [ "$count" -gt 0 ]; then echo "has-packages=true"; else echo "has-packages=false"; fi
} >> "$GITHUB_OUTPUT"
