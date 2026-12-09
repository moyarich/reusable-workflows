import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { expect, test } from "vitest";

const root = fileURLToPath(new URL("../src/", import.meta.url));

function directories(directory: string): string[] {
  return [
    directory,
    ...readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .flatMap((entry) => directories(join(directory, entry.name))),
  ];
}

test("index modules contain only direct re-exports without aliases", () => {
  const violations: string[] = [];
  for (const directory of directories(root)) {
    if (!readdirSync(directory).includes("index.ts")) continue;
    const path = join(directory, "index.ts");
    const source = ts.createSourceFile(
      path,
      readFileSync(path, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    for (const statement of source.statements) {
      if (
        !ts.isExportDeclaration(statement) ||
        !statement.moduleSpecifier ||
        (statement.exportClause &&
          (!ts.isNamedExports(statement.exportClause) ||
            statement.exportClause.elements.some(
              (element) => element.propertyName,
            )))
      ) {
        violations.push(
          relative(root, path) + ": " + statement.getText(source),
        );
      }
    }
  }
  expect(violations).toEqual([]);
});

test("feature barrels cover every non-bin sibling module and nested feature", () => {
  const missing: string[] = [];
  for (const directory of directories(root)) {
    const entries = readdirSync(directory, { withFileTypes: true });
    const modules = entries
      .filter(
        (entry) =>
          entry.isFile() &&
          entry.name.endsWith(".ts") &&
          entry.name !== "index.ts" &&
          !entry.name.endsWith("-bin.ts"),
      )
      .map((entry) => "./" + entry.name.replace(/\.ts$/, ".js"));
    for (const entry of entries) {
      if (
        entry.isDirectory() &&
        readdirSync(join(directory, entry.name)).includes("index.ts")
      )
        modules.push("./" + entry.name + "/index.js");
    }
    if (!modules.length) continue;
    const index = entries.find((entry) => entry.name === "index.ts");
    if (!index) {
      missing.push(relative(root, directory) + "/index.ts");
      continue;
    }
    const path = join(directory, index.name);
    const source = ts.createSourceFile(
      path,
      readFileSync(path, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const exported = new Set(
      source.statements.flatMap((statement) =>
        ts.isExportDeclaration(statement) &&
        statement.moduleSpecifier &&
        ts.isStringLiteral(statement.moduleSpecifier)
          ? [statement.moduleSpecifier.text]
          : [],
      ),
    );
    for (const module of modules)
      if (!exported.has(module))
        missing.push(relative(root, path) + ": " + module);
  }
  expect(missing).toEqual([]);
});
