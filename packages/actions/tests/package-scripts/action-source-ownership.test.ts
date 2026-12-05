import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const actions = fileURLToPath(new URL("../../src/release/", import.meta.url));
const workspace = fileURLToPath(
  new URL("../../../workspace-tools/", import.meta.url),
);

describe("Actions release source ownership", () => {
  it("keeps every release entry point a thin Workspace Tools re-export", () => {
    const files = readdirSync(actions).filter((name) => name.endsWith(".ts"));
    expect(files).toContain("release-target-cli.ts");
    const config = JSON.parse(
      readFileSync(resolve(workspace, "tsconfig.modules.json"), "utf8"),
    );
    for (const file of files) {
      const source = readFileSync(resolve(actions, file), "utf8").trim();
      const match =
        /^export \* from "@moyarich\/workspace-tools\/([a-z0-9/-]+)";$/.exec(
          source,
        );
      expect(match, file + " must delegate to Workspace Tools").not.toBeNull();
      const module = "src/" + match![1] + ".ts";
      expect(
        config.files,
        file + " must reference a compiled module",
      ).toContain(module);
      expect(() =>
        readFileSync(resolve(workspace, module), "utf8"),
      ).not.toThrow();
    }
  });
});
