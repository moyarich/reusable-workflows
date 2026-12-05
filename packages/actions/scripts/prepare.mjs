import { mkdirSync, rmSync, copyFileSync, writeFileSync } from "node:fs";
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
for (const name of [
  "canonical-release-cli",
  "staged-release-cli",
  "release-artifact-cli",
  "npm-publication-check-cli",
  "registry-policy-cli",
  "release-drafter-config-cli",
  "bulk-publish-plan-cli",
  "draft-release-version-cli",
  "release-package-selection-cli",
  "recover-vsix",
]) {
  writeFileSync(
    "build-input/" + name + ".ts",
    'export * from "@moyarich/workspace-tools/runtime/' + name + '";\n',
  );
}
writeFileSync(
  "build-input/combined-cli.ts",
  'import "@moyarich/workspace-tools/combined-cli";\n',
);
