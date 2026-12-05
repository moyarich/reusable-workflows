import { mkdirSync, rmSync, copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
rmSync("dist/actions", { recursive: true, force: true });
rmSync("build-input", { recursive: true, force: true });
mkdirSync("build-input/schemas", { recursive: true });
for (const name of [
  "copy-config.schema.json",
  "check-dist-config.schema.json",
]) {
  copyFileSync(
    fileURLToPath(
      import.meta.resolve("@moyarich/workspace-tools/schemas/" + name),
    ),
    "build-input/schemas/" + name,
  );
}
