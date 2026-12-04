import type { PublicationTarget } from "./publication.ts";

interface RegistryEntry {
  backend?: string;
  url?: string;
  enabled?: boolean;
  required?: boolean;
  query?: PublicationTarget["query"];
  "publish-mode"?: string;
  "token-source"?: string;
}

export interface RegistryDocument {
  registries?: Record<string, RegistryEntry>;
  "install-registry"?: string;
  "install-scope"?: string;
}

const isMapping = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** Resolve one registry policy for publication and metadata recovery. */
export function resolveRegistryPolicy(
  defaults: RegistryDocument,
  overrides: RegistryDocument,
  selection: string,
  urlOverride = "",
) {
  if (!isMapping(defaults?.registries))
    throw Error("Default registries must be a mapping");
  if (!isMapping(overrides.registries ?? {}))
    throw Error("Caller registries must be a mapping");
  const registryOverrides = overrides.registries ?? {};
  const aliases = new Set([
    ...Object.keys(defaults.registries),
    ...Object.keys(registryOverrides),
  ]);
  const entries = new Map<string, RegistryEntry>();
  for (const alias of aliases) {
    if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(alias) || alias === "all")
      throw Error("Invalid registry name: " + alias);
    const base = defaults.registries[alias];
    const override = registryOverrides[alias];
    if (
      (Object.hasOwn(defaults.registries, alias) && !isMapping(base)) ||
      (Object.hasOwn(registryOverrides, alias) && !isMapping(override))
    )
      throw Error("Invalid registry entry: " + alias);
    const entry = { ...base, ...override };
    for (const flag of ["enabled", "required"] as const) {
      if (Object.hasOwn(entry, flag) && typeof entry[flag] !== "boolean")
        throw Error("Invalid enabled/required flags for " + alias);
    }
    entries.set(alias, entry);
  }
  const enabled = [...entries].filter(([, entry]) => entry.enabled !== false);
  const selected =
    selection === "all"
      ? enabled
      : [...entries].filter(([alias]) => alias === selection);
  if (!selected.length) throw Error("Unknown registry selection: " + selection);
  if (urlOverride && selected.length !== 1)
    throw Error("URL override requires a single registry");
  if (urlOverride && enabled.length > 1)
    throw Error(
      "Registry URL override requires repository registry configuration for multi-destination releases",
    );
  const allTargets = enabled.map(([alias, entry]): PublicationTarget => {
    const value = urlOverride || entry.url || "";
    const url = URL.canParse(value) ? new URL(value) : null;
    if (
      !url ||
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw Error("Invalid HTTPS registry URL for " + alias);
    if (!["staged", "direct"].includes(entry["publish-mode"] ?? "direct"))
      throw Error("Invalid publish mode for " + alias);
    const backend = entry.backend ?? "custom";
    if (typeof backend !== "string" || !/^[a-z][a-z0-9_-]*$/.test(backend))
      throw Error("Invalid backend for " + alias);
    return {
      alias,
      registry: backend,
      url: value,
      query: entry.query ?? {},
      tokenSource: entry["token-source"] ?? "custom-registry-token",
    };
  });
  const targets = allTargets.filter((target) =>
    selected.some(([alias]) => alias === target.alias),
  );
  if (!targets.length) throw Error("Selected registry is disabled");
  return {
    targets,
    requiredTargets: allTargets.filter(
      (target) => entries.get(target.alias)?.required !== false,
    ),
    installRegistry:
      overrides["install-registry"] ?? defaults["install-registry"] ?? "",
    installScope: overrides["install-scope"] ?? defaults["install-scope"] ?? "",
  };
}
