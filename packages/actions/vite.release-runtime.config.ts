import { copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const fromPackage = (path: string) =>
  fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  ssr: { noExternal: true },
  plugins: [
    {
      name: "release-runtime-action",
      closeBundle() {
        copyFileSync(
          fromPackage("actions/release-runtime/action.yml"),
          fromPackage("../../actions/release-runtime/action.yml"),
        );
      },
    },
  ],
  build: {
    ssr: true,
    target: "node24",
    outDir: fromPackage("../../actions/release-runtime"),
    emptyOutDir: true,
    minify: false,
    rollupOptions: {
      input: {
        "find-canonical-release": fromPackage(
          "../workspace-tools/src/release-finalize/canonical-release-cli.ts",
        ),
        "finalize-staged-releases": fromPackage(
          "../workspace-tools/src/release-finalize/staged-release-cli.ts",
        ),
        "release-artifact": fromPackage(
          "../workspace-tools/src/release-publication/release-artifact-cli.ts",
        ),
        "check-npm-publication": fromPackage(
          "../workspace-tools/src/release-publication/npm-publication-check-cli.ts",
        ),
        "registry-policy": fromPackage(
          "../workspace-tools/src/release-finalize/registry-policy-cli.ts",
        ),
        "release-drafter-config": fromPackage(
          "../workspace-tools/src/prepare-release/release-drafter-config-cli.ts",
        ),
        "bulk-publish-plan": fromPackage(
          "../workspace-tools/src/publish/bulk-publish-plan-cli.ts",
        ),
        "draft-release-version": fromPackage(
          "../workspace-tools/src/release-identity/draft-release-version-cli.ts",
        ),
        "release-package-selection": fromPackage(
          "../workspace-tools/src/prepare-release/release-package-selection-cli.ts",
        ),
        "recover-vsix": fromPackage(
          "../workspace-tools/src/release-publication/recover-vsix.ts",
        ),
      },
      output: {
        entryFileNames: "[name].mjs",
        chunkFileNames: "[name]-[hash].mjs",
      },
    },
  },
});
