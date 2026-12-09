set -euo pipefail
[[ "$APPROVED_SHA" =~ ^[a-f0-9]{40}$ ]]
jq -ce '
  if type != "array" or length == 0 then error("No approved release packages") else . end
  | if all(.[]; (.name | type == "string" and length > 0) and
                  (.directory | type == "string" and test("^(packages|apps)/[A-Za-z0-9_./-]+$") and (contains("..") | not)) and
                  (.version | type == "string" and test("^[0-9]+\\.[0-9]+\\.[0-9]+(-[0-9A-Za-z.-]+)?$"))) then . else error("Invalid release package") end
' <<< "$PACKAGES" | node --input-type=module -e '
  import { readFileSync } from "node:fs";
  const { releaseIdentity } = await import((await import("node:child_process")).execFileSync("node", [process.env.WORKSPACE_TOOLS_RESOLVE, "release-identity/release-identity"], { encoding: "utf8" }).trim());
  const packages = JSON.parse(readFileSync(0, "utf8"));
  const include = packages.map((pkg) => ({
    ...pkg,
    identity: releaseIdentity({ directory: pkg.directory, manifest: pkg }, pkg.version, "package-name"),
  }));
  console.log("matrix=" + JSON.stringify({ include }));
' >> "$GITHUB_OUTPUT"
echo "## Approved release package matrix" >> "$GITHUB_STEP_SUMMARY"
jq -r '.[] | "- " + .name + "@" + .version + " (" + .directory + ")"' <<< "$PACKAGES" >> "$GITHUB_STEP_SUMMARY"
