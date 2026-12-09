import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("allows typed imports of compiled implementation and CLI modules", () => {
  const pkg = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  );
  expect(pkg.exports).toEqual({
    ".": { types: "./dist/index.d.ts", import: "./dist/index.js" },
    "./schemas/*": "./dist/schemas/*",
    "./*": { types: "./dist/*.d.ts", import: "./dist/*.js" },
  });
});

test("constructs independent root commands without parsing process arguments", async () => {
  const { createRootCliCommand } = await import("../src/bin/cli-entries.js");
  const first = createRootCliCommand();
  const second = createRootCliCommand();
  expect(first.name()).toBe("workspace-tools");
  expect(first).not.toBe(second);
  expect(first.commands.map((command) => command.name())).toContain(
    "release-artifact",
  );
});
