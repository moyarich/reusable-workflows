import { existsSync, readFileSync, readdirSync } from "node:fs";
import { expect, test } from "vitest";

test("Actions consumes public package exports without executable wrappers", () => {
  const root = new URL("../../", import.meta.url);
  const manifest = JSON.parse(
    readFileSync(new URL("package.json", root), "utf8"),
  );
  const workspaceTools = JSON.parse(
    readFileSync(new URL("../workspace-tools/package.json", root), "utf8"),
  );
  expect(manifest.dependencies[workspaceTools.name]).toBe(
    workspaceTools.version,
  );
  expect(existsSync(new URL("src", root))).toBe(false);
  expect(existsSync(new URL("vite.config.ts", root))).toBe(false);
  const distribution = new URL("../../actions/", root);
  expect(existsSync(new URL("cli/index.mjs", distribution))).toBe(false);
  expect(existsSync(new URL("release/_chunks", distribution))).toBe(false);
  for (const name of readdirSync(new URL("release/", distribution))) {
    expect(name.endsWith(".mjs"), name).toBe(false);
  }
});
