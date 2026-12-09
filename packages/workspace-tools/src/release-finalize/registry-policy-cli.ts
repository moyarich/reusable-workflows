import { Command } from "commander";
import { appendFileSync } from "node:fs";
import { loadRegistryPolicy } from "../release-publication/load-registry-policy.js";

/** Create the registry policy command. */
export function createRegistryPolicyCommand(): Command {
  return new Command("registry-policy")
    .description("Resolve npm registry policy from YAML")
    .argument("<defaults>", "Default registry policy file")
    .action((defaults: string) => {
      const {
        CONFIG_FILE,
        SELECTION,
        URL_OVERRIDE,
        GITHUB_ENV,
        GITHUB_OUTPUT,
      } = process.env;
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
    });
}
