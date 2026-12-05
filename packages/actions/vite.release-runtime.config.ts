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
          "src/release-runtime/canonical-release-cli.ts",
        ),
        "finalize-staged-releases": fromPackage(
          "src/release-runtime/staged-release-cli.ts",
        ),
        "release-artifact": fromPackage(
          "src/release-runtime/release-artifact-cli.ts",
        ),
        "check-npm-publication": fromPackage(
          "src/release-runtime/npm-publication-check-cli.ts",
        ),
        "registry-policy": fromPackage(
          "src/release-runtime/registry-policy-cli.ts",
        ),
        "release-drafter-config": fromPackage(
          "src/release-runtime/release-drafter-config-cli.ts",
        ),
        "bulk-publish-plan": fromPackage(
          "src/release-runtime/bulk-publish-plan-cli.ts",
        ),
        "draft-release-version": fromPackage(
          "src/release-runtime/draft-release-version-cli.ts",
        ),
        "release-package-selection": fromPackage(
          "src/release-runtime/release-package-selection-cli.ts",
        ),
        "recover-vsix": fromPackage("src/release-runtime/recover-vsix.ts"),
      },
      output: {
        entryFileNames: "[name].mjs",
        chunkFileNames: "[name]-[hash].mjs",
      },
    },
  },
});
