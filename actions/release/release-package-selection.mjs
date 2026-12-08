import { t as selectChangedDraftPackages } from "./_chunks/release-package-selection-CgmZBS8C.mjs";
// ../workspace-tools/dist/prepare-release/release-package-selection-cli.js
var { PACKAGES_JSON, VERSION_BUMP } = process.env;
process.stdout.write(JSON.stringify(selectChangedDraftPackages(process.cwd(), JSON.parse(PACKAGES_JSON || "[]"), VERSION_BUMP || "patch")));
export {};
