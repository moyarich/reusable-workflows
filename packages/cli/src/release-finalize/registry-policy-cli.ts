import { appendFileSync, readFileSync } from "node:fs";
import { parse } from "yaml";
import { resolveRegistryPolicy } from "../../../workspace-tools/src/release-publication/registry-policy.ts";

export function loadRegistryPolicy(
  defaultPath: string,
  overridePath = "",
  selection = "all",
  urlOverride = "",
) {
  return resolveRegistryPolicy(
    parse(readFileSync(defaultPath, "utf8")),
    overridePath ? parse(readFileSync(overridePath, "utf8")) : {},
    selection,
    urlOverride,
  );
}

const { CONFIG_FILE, SELECTION, URL_OVERRIDE, GITHUB_ENV, GITHUB_OUTPUT } =
  process.env;
const defaults = process.argv[2];
if (defaults && process.argv[1]?.endsWith("/registry-policy.mjs")) {
  const { targets, requiredTargets, installRegistry, installScope } =
    loadRegistryPolicy(defaults, CONFIG_FILE, SELECTION, URL_OVERRIDE);
  const single = targets.length === 1 ? targets[0] : null;
  if (!GITHUB_ENV || !GITHUB_OUTPUT)
    throw Error("GitHub Actions output paths are required");
  appendFileSync(
    GITHUB_ENV,
    [
      ["REGISTRIES_JSON", JSON.stringify(targets)],
      ["INSTALL_REGISTRY_URL", installRegistry],
      ["INSTALL_REGISTRY_SCOPE", installScope],
      ["EFFECTIVE_REGISTRY", single?.registry ?? "all"],
      ["EFFECTIVE_REGISTRY_URL", single?.url ?? ""],
    ]
      .map(([key, value]) => key + "=" + value)
      .join("\n") + "\n",
  );
  appendFileSync(
    GITHUB_OUTPUT,
    "targets-json=" +
      JSON.stringify(targets) +
      "\n" +
      "required-targets-json=" +
      JSON.stringify(requiredTargets) +
      "\n",
  );
  console.log(
    "Registry configuration selected: " +
      targets.map(({ alias }) => alias).join(", "),
  );
}
