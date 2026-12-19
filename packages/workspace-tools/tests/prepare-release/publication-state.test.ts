import { describe, expect, it, vi } from "vitest";
import { discoverPublishedVersions } from "../../src/prepare-release/publication-state.ts";
import type { RegistryCommand } from "../../src/release-publication/registry-transport.ts";
import type { WorkspacePackage } from "../../src/workspace/workspace.ts";

const pkg: WorkspacePackage = {
  directory: "packages/example",
  file: "packages/example/package.json",
  manifest: {
    name: "@owner/example",
    version: "0.1.0",
    publishConfig: { registry: "https://npm.pkg.github.com" },
  },
};

describe("first-release publication discovery", () => {
  it.each([
    { login: "owner", pages: [[{ name: "other" }]], absent: true },
    { login: "owner", pages: [[], [{ name: "example" }]], absent: false },
    { login: "other", pages: [[]], absent: false },
    { login: "owner", pages: [{ message: "invalid" }], absent: false },
  ])(
    "requires a successful owner inventory: $login $absent",
    ({ login, pages, absent }) => {
      vi.stubEnv("GH_PACKAGE_OWNER_TOKEN", "fixture-token");
      try {
        const run: RegistryCommand = (command, args, options) => {
          if (command === "npm" && args[0] === "config") return "undefined\n";
          if (command === "npm")
            throw { stdout: JSON.stringify({ error: { code: "E404" } }) };
          expect(options.env?.GH_TOKEN).toBe("fixture-token");
          return JSON.stringify(args.includes("user") ? { login } : pages);
        };
        if (absent)
          expect(
            discoverPublishedVersions(".", [pkg], run)[pkg.manifest.name],
          ).toBeNull();
        else
          expect(() => discoverPublishedVersions(".", [pkg], run)).toThrow(
            "Unable to verify publication state",
          );
      } finally {
        vi.unstubAllEnvs();
      }
    },
  );

  it.each([
    ["https://npm.pkg.github.com/", "https://registry.npmjs.org", true],
    ["undefined", "https://npm.pkg.github.com", true],
    ["https://registry.npmjs.org", "https://npm.pkg.github.com", false],
    ["undefined", "https://registry.npmjs.org", false],
  ])(
    "uses effective npm registry: %s, default %s",
    (scoped, defaultRegistry, absent) => {
      vi.stubEnv("GH_PACKAGE_OWNER_TOKEN", "fixture-token");
      try {
        const inherited: WorkspacePackage = {
          ...pkg,
          manifest: { ...pkg.manifest, publishConfig: {} },
        };
        const run: RegistryCommand = (command, args) => {
          if (command === "npm") {
            if (args[0] === "config")
              return args[2] === "@owner:registry" ? scoped : defaultRegistry;
            throw { stdout: JSON.stringify({ error: { code: "E404" } }) };
          }
          expect(absent).toBe(true);
          return JSON.stringify(
            args.includes("user") ? { login: "owner" } : [[]],
          );
        };
        if (absent)
          expect(
            discoverPublishedVersions(".", [inherited], run)[pkg.manifest.name],
          ).toBeNull();
        else
          expect(() =>
            discoverPublishedVersions(".", [inherited], run),
          ).toThrow("Unable to verify publication state");
      } finally {
        vi.unstubAllEnvs();
      }
    },
  );

  it("never treats authentication or network failures as unpublished", () => {
    vi.stubEnv("GH_PACKAGE_OWNER_TOKEN", "fixture-token");
    try {
      const run: RegistryCommand = (command) => {
        expect(command).toBe("npm");
        throw { stdout: JSON.stringify({ error: { code: "E401" } }) };
      };
      expect(() => discoverPublishedVersions(".", [pkg], run)).toThrow(
        "Unable to verify publication state",
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
