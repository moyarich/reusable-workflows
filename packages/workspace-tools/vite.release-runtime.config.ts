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
      input: {
        "find-canonical-release": fromPackage(
          "src/release-finalize/canonical-release-cli.ts",
        ),
        "finalize-staged-releases": fromPackage(
          "src/release-finalize/staged-release-cli.ts",
        ),
        "release-artifact": fromPackage(
          "src/release-publication/release-artifact-cli.ts",
        ),
        "check-npm-publication": fromPackage(
          "src/release-publication/npm-publication-check-cli.ts",
        ),
        "registry-policy": fromPackage(
          "src/release-finalize/registry-policy-cli.ts",
        ),
        "release-drafter-config": fromPackage(
          "src/prepare-release/release-drafter-config-cli.ts",
        ),
        "bulk-publish-plan": fromPackage(
          "src/publish/bulk-publish-plan-cli.ts",
        ),
        "draft-release-version": fromPackage(
          "src/release-identity/draft-release-version-cli.ts",
        ),
        "release-package-selection": fromPackage(
          "src/prepare-release/release-package-selection-cli.ts",
        ),
        "recover-vsix": fromPackage(
          "src/release-publication/recover-vsix.ts",
        ),
      },
      output: {
        entryFileNames: "[name].mjs",
        chunkFileNames: "[name]-[hash].mjs",
      },
    },
  },
});
