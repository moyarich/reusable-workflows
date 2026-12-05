import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const fromPackage = (path: string) =>
  fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  ssr: { noExternal: true },
  build: {
    ssr: true,
    target: "node24",
    outDir: fromPackage("dist/actions/release"),
    emptyOutDir: true,
    minify: false,
    rollupOptions: {
      preserveEntrySignatures: "strict",
      input: {
        "find-canonical-release": fromPackage(
          "src/release/canonical-release-cli.ts",
        ),
        "finalize-staged-releases": fromPackage(
          "src/release/staged-release-cli.ts",
        ),
        "release-artifact": fromPackage("src/release/release-artifact-cli.ts"),
        "release-target": fromPackage("src/release/release-target-cli.ts"),
        "extension-registry-policy": fromPackage(
          "src/release/extension-registry-policy-cli.ts",
        ),
        "release-record": fromPackage("src/release/release-record-cli.ts"),
        "publication-content": fromPackage(
          "src/release/publication-content-cli.ts",
        ),
        "publication-guards": fromPackage(
          "src/release/publication-guards-cli.ts",
        ),
        "check-npm-publication": fromPackage(
          "src/release/npm-publication-check-cli.ts",
        ),
        "registry-policy": fromPackage("src/release/registry-policy-cli.ts"),
        "release-drafter-config": fromPackage(
          "src/release/release-drafter-config-cli.ts",
        ),
        "bulk-publish-plan": fromPackage(
          "src/release/bulk-publish-plan-cli.ts",
        ),
        "draft-release-version": fromPackage(
          "src/release/draft-release-version-cli.ts",
        ),
        "release-package-selection": fromPackage(
          "src/release/release-package-selection-cli.ts",
        ),
        "recover-vsix": fromPackage("src/release/recover-vsix.ts"),
      },
      output: {
        entryFileNames: "[name].mjs",
        chunkFileNames: "[name]-[hash].mjs",
      },
    },
  },
});
