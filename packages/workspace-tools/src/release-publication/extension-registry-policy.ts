type Entry = Record<string, unknown>;
const mapping = (value: unknown): value is Entry =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** Resolve extension registry aliases while preserving artifact-specific override restrictions. */
export function resolveExtensionRegistries(
  type: "vscode" | "browser",
  defaults: unknown,
  overrides: unknown,
  selection: string,
) {
  if (!mapping(defaults) || !mapping(overrides))
    throw Error("Registry definitions must be mappings");
  const configured = new Map<string, Entry>();
  for (const alias of new Set([
    ...Object.keys(defaults),
    ...Object.keys(overrides),
  ])) {
    if (!/^[a-z][a-z0-9_-]*$/.test(alias) || alias === "all")
      throw Error("Invalid registry alias: " + alias);
    const base = Object.hasOwn(defaults, alias) ? defaults[alias] : {};
    const extra = Object.hasOwn(overrides, alias) ? overrides[alias] : {};
    if (!mapping(base) || !mapping(extra))
      throw Error("Invalid registry entry: " + alias);
    if (
      type === "browser" &&
      (!Object.hasOwn(defaults, alias) ||
        Object.keys(extra).some(
          (key) => !["enabled", "required"].includes(key),
        ))
    )
      throw Error("Invalid browser registry override: " + alias);
    const entry = { ...base, ...extra };
    for (const flag of ["enabled", "required"]) {
      if (
        (type === "browser" || Object.hasOwn(entry, flag)) &&
        typeof entry[flag] !== "boolean"
      )
        throw Error("Invalid enabled/required flags for " + alias);
    }
    if (type === "vscode") {
      const url =
        typeof entry.url === "string" && URL.canParse(entry.url)
          ? new URL(entry.url)
          : null;
      if (
        !url ||
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        url.search ||
        url.hash
      )
        throw Error("Invalid HTTPS registry endpoint for " + alias);
      if (
        typeof entry.backend !== "string" ||
        typeof entry["publish-command"] !== "string" ||
        typeof entry["token-source"] !== "string" ||
        !/^[A-Za-z_][A-Za-z0-9_]*$/.test(entry["token-source"]) ||
        typeof entry["token-env"] !== "string" ||
        !/^[A-Z][A-Z0-9_]*$/.test(entry["token-env"])
      )
        throw Error("Invalid registry publication configuration: " + alias);
    }
    configured.set(alias, entry);
  }
  const enabled = [...configured].filter(
    ([, entry]) => entry.enabled !== false,
  );
  const selected = enabled.filter(
    ([alias]) => selection === "all" || selection === alias,
  );
  if (!selected.length)
    throw Error("Unknown or disabled registry: " + selection);
  const required = enabled.filter(([, entry]) => entry.required !== false);
  return {
    aliases: [...configured.keys()],
    selected: selected.map(([alias]) => alias),
    required: required.map(([alias]) => alias),
    targets: selected.map(([alias, entry]) => ({ ...entry, alias })),
    requiredTargets: required.map(([alias, entry]) => ({ ...entry, alias })),
  };
}
