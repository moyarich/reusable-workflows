import { packageBin } from "@moyarich/vite-plugin-package-bin";
import { defineConfig } from "vite";

const entries: Record<string, string> = {
  "workspace-tools": "src/bin/cli-entries.ts",
  "issue-dependency-tree":
    "src/issue-dependency-tree/issue-dependency-tree-cli.ts",
  "discover-packages": "src/discover-packages/discover-packages-cli.ts",
  "workspace-release": "src/release/release-cli.ts",
  "sim-version-resolver":
    "src/sim-version-resolver/sim-version-resolver-cli.ts",
  "workspace-publish": "src/publish/publish-cli.ts",
  "workspace-dependency-check": "src/dependency-check/dependency-check-cli.ts",
  "workspace-package-lock": "src/package-lock/package-lock-cli.ts",
  "workspace-release-identity": "src/release-identity/release-identity-cli.ts",
  "workspace-check-jsdoc": "src/check-jsdoc/check-jsdoc-cli.ts",
  "workspace-approved-release":
    "src/release-identity/workspace-approved-release.ts",
};

export default defineConfig({
  plugins: [
    packageBin({
      outDir: "dist/bin",
      emptyOutDir: false,
      builds: [
        {
          input: entries,
          external: ["oxc-parser"],
        },
        {
          input: {
            "workspace-prepare-release":
              "src/prepare-release/prepare-release-cli.ts",
          },
          external: [/^@changesets\//, "oxc-parser"],
        },
      ],
    }),
  ],
});
