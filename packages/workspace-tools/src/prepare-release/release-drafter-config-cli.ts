import { readFileSync, writeFileSync } from "node:fs";
import { renderReleaseDrafterConfig } from "./release-drafter-config.ts";

const [template, output] = process.argv.slice(2);
const environment = process.env;
writeFileSync(
  output,
  renderReleaseDrafterConfig(readFileSync(template, "utf8"), {
    nameTemplate: environment.RELEASE_NAME_INPUT ?? "",
    tag: environment.RELEASE_TAG_INPUT ?? "",
    tagPrefix: environment.TAG_PREFIX ?? "",
    packageName: environment.PACKAGE_NAME ?? "",
    packageDirectory: environment.TARGET_PATH ?? ".",
    includePaths: JSON.parse(environment.INCLUDE_PATHS || "[]"),
    version: environment.INPUT_VERSION ?? "",
  }),
);
