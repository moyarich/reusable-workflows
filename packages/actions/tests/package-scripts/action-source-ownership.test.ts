import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("Actions consumes public package exports without executable wrappers", () => {
  const root = new URL("../../", import.meta.url);
  const manifest = JSON.parse(
    readFileSync(new URL("package.json", root), "utf8"),
  );
  const workspaceTools = JSON.parse(
    readFileSync(new URL("../workspace-tools/package.json", root), "utf8"),
  );
  const config = readFileSync(new URL("vite.config.ts", root), "utf8");
  expect(manifest.dependencies[workspaceTools.name]).toBe(
    workspaceTools.version,
  );
  expect(existsSync(new URL("src", root))).toBe(false);
  expect(config).toContain('import.meta.resolve("@moyarich/workspace-tools/"');
  expect(config).not.toContain("../workspace-tools");
  for (const name of Object.keys(workspaceTools.exports).filter((name) =>
    name.startsWith("./release/"),
  )) {
    expect(config).toContain(JSON.stringify(name.slice(2)));
  }
});
