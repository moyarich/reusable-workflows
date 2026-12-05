import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const fromPackage = (path: string) =>
  fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  ssr: { noExternal: true },
  build: {
    ssr: true,
    target: "node24",
    outDir: fromPackage("dist/actions/release-runtime"),
    emptyOutDir: true,
    minify: false,
    rollupOptions: {
      preserveEntrySignatures: "strict",
      input: {
        "find-canonical-release": fromPackage(
          "build-input/canonical-release-cli.ts",
        ),
        "finalize-staged-releases": fromPackage(
          "build-input/staged-release-cli.ts",
        ),
        "release-artifact": fromPackage("build-input/release-artifact-cli.ts"),
        "check-npm-publication": fromPackage(
          "build-input/npm-publication-check-cli.ts",
        ),
        "registry-policy": fromPackage("build-input/registry-policy-cli.ts"),
        "release-drafter-config": fromPackage(
          "build-input/release-drafter-config-cli.ts",
        ),
        "bulk-publish-plan": fromPackage(
          "build-input/bulk-publish-plan-cli.ts",
        ),
        "draft-release-version": fromPackage(
          "build-input/draft-release-version-cli.ts",
        ),
        "release-package-selection": fromPackage(
          "build-input/release-package-selection-cli.ts",
        ),
        "recover-vsix": fromPackage("build-input/recover-vsix.ts"),
      },
      output: {
        entryFileNames: "[name].mjs",
        chunkFileNames: "[name]-[hash].mjs",
      },
    },
  },
});
