import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

const actions = fileURLToPath(new URL("../../src/", import.meta.url));
const manifest = JSON.parse(
  readFileSync(
    new URL("../../../workspace-tools/package.json", import.meta.url),
    "utf8",
  ),
);
const packageName = manifest.name as string;
const exports = manifest.exports as Record<string, unknown>;

describe("Actions package boundary", () => {
  it("keeps release entry points as thin public package re-exports", () => {
    const files = readdirSync(resolve(actions, "release")).filter((name) =>
      name.endsWith(".ts"),
    );
    expect(files).toContain("release-target-cli.ts");
    for (const file of files) {
      const source = readFileSync(
        resolve(actions, "release", file),
        "utf8",
      ).trim();
      const match = /^export \* from "([^"]+)";$/.exec(source);
      expect(match, file).not.toBeNull();
      expect(match![1]).toBe(
        packageName + "/release/" + file.replace(/-cli\.ts$/, ""),
      );
      expect(
        Object.hasOwn(exports, "./" + match![1].slice(packageName.length + 1)),
      ).toBe(true);
    }
  });

  it("consumes only explicitly exported Workspace Tools APIs", () => {
    const entries = readdirSync(actions, {
      recursive: true,
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
      .map((entry) => resolve(entry.parentPath, entry.name))
      .filter((file) => !file.startsWith(resolve(actions, "release") + sep));
    expect(entries.length).toBeGreaterThan(0);
    for (const file of entries) {
      const source = readFileSync(file, "utf8");
      const imports = [
        ...source.matchAll(/(?:from\s+|import\s+)"([^"]+)"/g),
      ].map((match) => match[1]);
      const dependencies = imports.filter(
        (name) => name === packageName || name.startsWith(packageName + "/"),
      );
      expect(dependencies.length, file).toBeGreaterThan(0);
      for (const name of dependencies) {
        const subpath =
          name === packageName
            ? "."
            : "./" + name.slice(packageName.length + 1);
        expect(Object.hasOwn(exports, subpath), file + ": " + name).toBe(true);
      }
      expect(
        imports.some(
          (name) => name.includes("workspace-tools/") && name.startsWith("."),
        ),
        file,
      ).toBe(false);
    }
  });
});
