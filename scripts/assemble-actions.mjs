import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
} from "node:fs";
import { dirname, join, relative, resolve, isAbsolute } from "node:path";
import { parse } from "yaml";
import { fileURLToPath, pathToFileURL } from "node:url";

function collect(source, target) {
  mkdirSync(target, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const from = join(source, entry.name);
    const to = join(target, entry.name);
    if (entry.isDirectory()) collect(from, to);
    else {
      if (!entry.isFile() || existsSync(to))
        throw Error("Invalid or duplicate action artifact: " + to);
      cpSync(from, to, { errorOnExist: true, force: false });
    }
  }
}

function validateManifests(root, directory = root) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) {
      validateManifests(root, file);
      continue;
    }
    if (!["action.yml", "action.yaml"].includes(entry.name)) continue;
    const manifest = parse(readFileSync(file, "utf8"));
    const runs = manifest?.runs;
    if (!runs || typeof runs.using !== "string")
      throw Error("Invalid action manifest: " + file);
    function requireArtifact(name) {
      const target = resolve(dirname(file), name);
      const rel = relative(root, target);
      if (
        isAbsolute(name) ||
        rel === ".." ||
        rel.startsWith("../") ||
        !existsSync(target) ||
        !statSync(target).isFile()
      )
        throw Error(
          "Missing or unsafe action runtime: " + name + " in " + file,
        );
    }
    if (runs.using.startsWith("node")) {
      if (typeof runs.main !== "string")
        throw Error("Missing action main: " + file);
      for (const key of ["main", "pre", "post"])
        if (typeof runs[key] === "string") requireArtifact(runs[key]);
    } else if (runs.using === "composite") {
      if (!Array.isArray(runs.steps))
        throw Error("Missing composite steps: " + file);
      for (const step of runs.steps) {
        for (const match of String(step.run ?? "").matchAll(
          /\$GITHUB_ACTION_PATH\/([\w./-]+\.mjs)/g,
        ))
          requireArtifact(match[1]);
        for (const value of Object.values(step.env ?? {})) {
          if (typeof value !== "string") continue;
          const match = value.match(
            /^\$\{\{\s*github\.action_path\s*\}\}\/([\w./-]+\.mjs)$/,
          );
          if (match) requireArtifact(match[1]);
        }
      }
    }
  }
}

export function assembleActions(root) {
  const staging = mkdtempSync(join(root, ".actions-stage-"));
  const output = resolve(root, "actions");
  const backup = join(staging, "previous");
  const next = join(staging, "next");
  try {
    const contributors = readdirSync(join(root, "packages"), {
      withFileTypes: true,
    })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(root, "packages", entry.name))
      .filter((dir) => {
        const manifest = join(dir, "package.json");
        return (
          existsSync(manifest) &&
          typeof JSON.parse(readFileSync(manifest, "utf8")).scripts?.[
            "build:actions"
          ] === "string"
        );
      })
      .sort();
    if (!contributors.length) throw Error("No action artifact contributors");
    for (const dir of contributors) collect(join(dir, "dist/actions"), next);
    collect(join(root, "packages/workspace-tools/dist/actions"), next);
    collect(
      join(root, "packages/workspace-tools/dist/schemas"),
      join(next, "schemas"),
    );
    for (const file of [
      "cli/index.mjs",
      "release/action.yml",
      "release/find-canonical-release.mjs",
      "release/finalize-staged-releases.mjs",
      "release/registry-policy.mjs",
      "release/release-artifact.mjs",
      "release/check-npm-publication.mjs",
      "release/release-drafter-config.mjs",
      "release/bulk-publish-plan.mjs",
      "release/draft-release-version.mjs",
      "release/release-package-selection.mjs",
      "release/recover-vsix.mjs",
      "check-dist/action.yml",
      "check-dist/index.mjs",
      "resolve-workspaces/action.yml",
      "resolve-workspaces/index.mjs",
      "schemas/check-dist-config.schema.json",
      "schemas/copy-config.schema.json",
    ]) {
      if (!existsSync(join(next, file)))
        throw Error("Missing action artifact: " + file);
    }
    validateManifests(next);
    if (existsSync(output)) renameSync(output, backup);
    try {
      renameSync(next, output);
    } catch (error) {
      if (existsSync(backup)) renameSync(backup, output);
      throw error;
    }
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  assembleActions(fileURLToPath(new URL("../", import.meta.url)));
}
