import { expect, test } from "vitest";
import { inspectRecoveryRegistryState } from "../../src/release-publication/recovery-registry-state.js";

test("inspects both registries and forwards credentials only to GitHub", () => {
  const result = inspectRecoveryRegistryState(
    { name: "@test/core", version: "1.0.0" },
    "test-token",
    (_identity, registry, field) => {
      expect(field).toBe("version");
      if (registry.url === "https://registry.npmjs.org") {
        expect(registry.token).toBeUndefined();
        return true;
      }
      expect(registry.token).toBe("test-token");
      return null;
    },
  );
  expect(result).toEqual({
    npm: "published",
    github: "missing",
    publishedRegistries: ["https://registry.npmjs.org"],
  });
});

test("registry query failures remain unknown, never missing", () => {
  expect(
    inspectRecoveryRegistryState(
      { name: "core", version: "1.0.0" },
      undefined,
      () => {
        throw new Error("network failure");
      },
    ),
  ).toEqual({ npm: "unknown", github: "unknown", publishedRegistries: [] });
});
