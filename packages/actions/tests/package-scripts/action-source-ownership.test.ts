import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

const actions = fileURLToPath(new URL("../../src/", import.meta.url));
const workspace = fileURLToPath(
  new URL("../../../workspace-tools/", import.meta.url),
);

describe("Actions source ownership", () => {
  it("keeps every release entry point a thin Workspace Tools re-export", () => {
    const files = readdirSync(resolve(actions, "release")).filter((name) =>
      name.endsWith(".ts"),
    );
    expect(files).toContain("release-target-cli.ts");
    const config = JSON.parse(
      readFileSync(resolve(workspace, "tsconfig.modules.json"), "utf8"),
    );
    for (const file of files) {
      const source = readFileSync(
        resolve(actions, "release", file),
        "utf8",
      ).trim();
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

  it("keeps non-release adapters limited to delegation and action diagnostics", () => {
    const config = JSON.parse(
      readFileSync(resolve(workspace, "tsconfig.modules.json"), "utf8"),
    );
    const entries = readdirSync(actions, {
      recursive: true,
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
      .map((entry) => resolve(entry.parentPath, entry.name))
      .filter((file) => !file.startsWith(resolve(actions, "release") + sep));
    expect(entries.length).toBeGreaterThan(0);
    for (const file of entries) {
      const source = readFileSync(file, "utf8")
        .replace(/\/\*\*[\s\S]*?\*\//g, "")
        .trim();
      const imports = [
        ...source.matchAll(
          /(?:from\s+|import\s+)"@moyarich\/workspace-tools\/([a-z0-9/-]+)";/g,
        ),
      ];
      expect(imports, file).toHaveLength(1);
      const module = "src/" + imports[0][1] + ".ts";
      expect(config.files, file).toContain(module);
      expect(() =>
        readFileSync(resolve(workspace, module), "utf8"),
      ).not.toThrow();
      const simple = /^import \{ (\w+) \} from "[^"]+";\s*(?:await )?\1\(\);$/;
      const sideEffect = /^import "@moyarich\/workspace-tools\/[a-z0-9/-]+";$/;
      // Existing GitHub-specific diagnostic adapters are explicitly bounded.
      const diagnostics = new Map([
        [
          "release-draft-sync",
          "try { runAction(); } catch (error) { const message = error instanceof Error ? error.message : String(error); process.stderr.write(`release-draft-sync: ${message}\\n`); process.exitCode = 1; }",
        ],
        [
          "validate-release-identity",
          'try { runAction(); } catch (error) { console.error( "::error::" + (error instanceof Error ? error.message : String(error)), ); process.exitCode = 1; }',
        ],
      ]);
      const adapter = file.split(sep).at(-2)!;
      const normalize = (value: string) => value.replace(/\s+/g, "");
      const diagnostic = diagnostics.get(adapter);
      const valid =
        simple.test(source) ||
        sideEffect.test(source) ||
        (diagnostic !== undefined &&
          normalize(
            source.replace(/^import \{ runAction \} from "[^"]+";\s*/, ""),
          ) === normalize(diagnostic));
      expect(valid, file + " must contain only a thin Action adapter").toBe(
        true,
      );
    }
  });
});
