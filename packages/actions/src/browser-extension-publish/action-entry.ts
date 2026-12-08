import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromePublish } from "@moyarich/workspace-tools/browser-extension-publish/chrome-publish";
import { firefoxPublish } from "@moyarich/workspace-tools/browser-extension-publish/firefox-publish";
import { validate } from "@moyarich/workspace-tools/browser-extension-publish/manifest";
import { packageExtension } from "@moyarich/workspace-tools/browser-extension-publish/package-extension";

const [operation, ...args] = process.argv.slice(2);
const { values } = parseArgs({
  args,
  options: {
    "build-directory": { type: "string" },
    registry: { type: "string", default: "all" },
    "firefox-addon-id": { type: "string", default: "" },
    archive: { type: "string" },
    output: { type: "string", default: "extension.zip" },
    "output-directory": { type: "string", default: "firefox-signed" },
    "publisher-id": { type: "string" },
    "extension-id": { type: "string" },
  },
});
function required(
  name: "build-directory" | "archive" | "publisher-id" | "extension-id",
): string {
  const value = values[name];
  if (value === undefined) throw new Error(`${name} is required`);
  return value;
}

switch (operation) {
  case "validate": {
    const registry = values.registry;
    if (registry !== "chrome" && registry !== "firefox" && registry !== "all")
      throw new Error("registry must be chrome, firefox, or all");
    const result = validate(
      required("build-directory"),
      registry,
      values["firefox-addon-id"],
    );
    if (process.env.GITHUB_OUTPUT)
      appendFileSync(process.env.GITHUB_OUTPUT, `version=${result.version}\n`);
    console.log(JSON.stringify({ name: result.name, version: result.version }));
    break;
  }
  case "package":
    console.log(
      `Packaged ${packageExtension(required("build-directory"), values.output)}`,
    );
    break;
  case "publish-chrome":
    await chromePublish(resolve(required("archive")), {
      publisher: required("publisher-id"),
      extension: required("extension-id"),
    });
    console.log("Chrome Web Store publication submitted");
    break;
  case "publish-firefox":
    await firefoxPublish(
      required("build-directory"),
      values["output-directory"],
    );
    console.log("Firefox Add-ons submission completed");
    break;
  default:
    throw new Error("Unknown browser extension operation: " + operation);
}
