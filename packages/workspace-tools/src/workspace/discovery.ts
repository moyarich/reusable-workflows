import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

export function globRegex(glob: string) {
  let pattern = "^";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        i++;
        if (glob[i + 1] === "/") {
          i++;
          pattern += "(?:.*/)?";
        } else pattern += ".*";
      } else pattern += "[^/]*";
    } else if (c === "?") pattern += "[^/]";
    else
      pattern += new Set([
        ".",
        "+",
        "^",
        "$",
        "(",
        ")",
        "{",
        "}",
        "|",
        "[",
        "]",
        "\\",
      ]).has(c)
        ? "\\" + c
        : c;
  }
  return new RegExp(pattern + "$");
}

/** Enumerate declared workspace manifests from the working tree, not Git's index. */
export function workspaceManifestFiles(
  root: string,
  patterns: string[],
): string[] {
  const normalized = patterns.map((p) =>
    p.replace(/^\.\//, "").replace(/\/$/, ""),
  );
  const include = normalized
    .filter((p) => p && !p.startsWith("!"))
    .map(globRegex);
  const exclude = normalized
    .filter((p) => p.startsWith("!"))
    .map((p) => globRegex(p.slice(1)));
  if (!include.length) return [];
  const result: string[] = [];
  function walk(directory: string) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (
        !entry.isDirectory() ||
        ["node_modules", ".git", ".publish", "dist"].includes(entry.name)
      )
        continue;
      const full = path.join(directory, entry.name);
      const relative = path.relative(root, full).split(path.sep).join("/");
      const file = path.join(full, "package.json");
      if (
        include.some((p) => p.test(relative)) &&
        !exclude.some((p) => p.test(relative)) &&
        existsSync(file)
      )
        result.push(file);
      walk(full);
    }
  }
  walk(path.resolve(root));
  return result.sort();
}

export function declaredWorkspacePatterns(root: string): string[] | undefined {
  const file = path.join(root, "package.json");
  if (!existsSync(file)) return undefined;
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  const patterns = Array.isArray(manifest.workspaces)
    ? manifest.workspaces
    : manifest.workspaces?.packages;
  return Array.isArray(patterns)
    ? patterns.filter((p: unknown): p is string => typeof p === "string")
    : undefined;
}
