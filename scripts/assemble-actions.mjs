import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const staging = mkdtempSync(join(root, ".actions-stage-"));
const output = resolve(root, "actions");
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
try {
  for (const name of ["workspace-tools", "actions"])
    collect(join(root, "packages", name, "dist/actions"), staging);
  for (const file of [
    "cli/index.mjs",
    "release-runtime/action.yml",
    "release-runtime/find-canonical-release.mjs",
    "check-dist/action.yml",
    "check-dist/index.mjs",
  ]) {
    if (!existsSync(join(staging, file)))
      throw Error("Missing action artifact: " + file);
  }
  rmSync(output, { recursive: true, force: true });
  renameSync(staging, output);
} finally {
  rmSync(staging, { recursive: true, force: true });
}
