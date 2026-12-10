/** Require a nonempty GitHub Actions environment value. */
export function requireActionEnvironment(
  env: Record<string, string | undefined>,
  name: string,
): string {
  const value = env[name];
  if (!value || /[\r\n\0]/.test(value))
    throw Error("Missing or invalid action environment: " + name);
  return value;
}

/** Parse explicit action boolean flags without silent coercion. */
export function requireActionBoolean(
  value: string | undefined,
  name: string,
): boolean {
  if (value !== "true" && value !== "false")
    throw Error("Invalid action flag: " + name);
  return value === "true";
}
