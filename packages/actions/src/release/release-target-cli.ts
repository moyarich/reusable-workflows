import { resolveExtensionReleaseTarget } from "@moyarich/workspace-tools/prepare-release/release-targets";

const [directory, type, prefix = "v", tag = ""] = process.argv.slice(2);
if (type !== "vscode" && type !== "browser")
  throw Error("Unsupported extension artifact type");
console.log(
  JSON.stringify(
    resolveExtensionReleaseTarget(process.cwd(), directory, type, prefix, tag),
  ),
);
