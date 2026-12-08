import { t as resolveExtensionReleaseTarget } from "./_chunks/release-targets-BFHaI0j5.mjs";
// ../workspace-tools/dist/prepare-release/release-target-cli.js
var [directory, type, prefix = "v", tag = ""] = process.argv.slice(2);
if (type !== "vscode" && type !== "browser") throw Error("Unsupported extension artifact type");
console.log(JSON.stringify(resolveExtensionReleaseTarget(process.cwd(), directory, type, prefix, tag)));
export {};
