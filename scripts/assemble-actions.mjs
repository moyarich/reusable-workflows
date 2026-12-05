import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
} from "node:fs";
import { join, resolve } from "node:path";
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
    for (const file of [
      "cli/index.mjs",
      "cli/copy-files-config.schema.json",
      "release-runtime/action.yml",
      "release-runtime/find-canonical-release.mjs",
      "release-runtime/finalize-staged-releases.mjs",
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
