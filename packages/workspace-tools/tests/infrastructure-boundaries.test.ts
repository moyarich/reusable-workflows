import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { expect, test } from "vitest";

const root = fileURLToPath(new URL("../src/", import.meta.url));

function sources(directory: string): ts.SourceFile[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return entry.name.endsWith(".ts")
      ? [
          ts.createSourceFile(
            path,
            readFileSync(path, "utf8"),
            ts.ScriptTarget.Latest,
            true,
          ),
        ]
      : [];
  });
}

function visitCalls(
  source: ts.SourceFile,
  inspect: (node: ts.CallExpression) => void,
) {
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) inspect(node);
    ts.forEachChild(node, visit);
  }
  visit(source);
}

test("recovery features delegate Git and GitHub execution to shared infrastructure", () => {
  const violations: string[] = [];
  const features = ["release-finalize", "release-identity"];
  for (const feature of features) {
    for (const source of sources(join(root, feature))) {
      visitCalls(source, (node) => {
        const command = node.arguments[0];
        if (
          !command ||
          !ts.isStringLiteralLike(command) ||
          !["git", "gh"].includes(command.text)
        )
          return;
        const callee = node.expression.getText(source);
        // Injected restore-source commands are dependency seams, not process execution.
        if (
          feature === "release-identity" &&
          source.fileName.endsWith("/restore-source.ts") &&
          callee === "command"
        )
          return;
        // Restrict direct child-process calls and generic command dispatchers.
        if (
          /^(?:.*\.)?(?:execFileSync|execFile|spawnSync|spawn|run|command)$/.test(
            callee,
          )
        )
          violations.push(
            relative(root, source.fileName) + ": " + node.getText(source),
          );
      });
    }
  }
  expect(violations).toEqual([]);
});

test("shared infrastructure does not depend on release orchestration or CLI barrels", () => {
  const violations: string[] = [];
  for (const feature of ["git", "github-api", "github-actions", "markdown"]) {
    for (const source of sources(join(root, feature))) {
      for (const statement of source.statements) {
        if (
          !ts.isImportDeclaration(statement) &&
          !ts.isExportDeclaration(statement)
        )
          continue;
        const specifier = statement.moduleSpecifier;
        if (!specifier || !ts.isStringLiteralLike(specifier)) continue;
        const name = specifier.text;
        if (
          name.startsWith("../") &&
          !/^\.\.\/(git|github-api|github-actions|markdown)\//.test(name)
        )
          violations.push(relative(root, source.fileName) + ": " + name);
      }
    }
  }
  expect(violations).toEqual([]);
});
