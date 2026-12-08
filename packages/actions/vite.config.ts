import { globSync } from "node:fs";
import { basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";

const fromPackage = (path: string) =>
  fileURLToPath(new URL(path, import.meta.url));
const root = fromPackage("./");
const actionEntries = Object.fromEntries(
  globSync("src/*/action-entry.ts", { cwd: root })
    .sort()
    .map((file) => [`${basename(dirname(file))}/index`, fromPackage(file)]),
);
const releaseEntries = {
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
      };

export default defineConfig({
  root,
  resolve: { alias: { "@": fromPackage("src") } },
  build: {
    target: "node24",
    minify: false,
    emptyOutDir: false,
    copyPublicDir: false,
  },
  plugins: [
    viteStaticCopy({
      targets: [
        {
          src: "build-input/schemas/*.json",
          dest: "schemas",
          rename: { stripBase: true },
        },
        {
          src: "build-input/schemas/check-dist-config.schema.json",
          dest: "check-dist",
          rename: { stripBase: true },
        },
        {
          src: "build-input/schemas/copy-config.schema.json",
          dest: "copy-files-to-another-repository",
          rename: { stripBase: true, name: "config.schema.json" },
        },
        {
          src: "build-input/schemas/copy-config.schema.json",
          dest: "cli",
          rename: { stripBase: true, name: "copy-files-config.schema.json" },
        },
        {
          src: "actions/**/*",
          dest: ".",
          rename: { stripBase: 1 },
        },
      ],
    }),
  ],
  environments: {
    client: {
      consumer: "server",
      resolve: { noExternal: true },
      build: {
        outDir: fromPackage("dist/actions"),
        rolldownOptions: {
          preserveEntrySignatures: "strict",
          input: actionEntries,
          output: {
            entryFileNames: "[name].mjs",
            chunkFileNames: "_chunks/[name]-[hash].mjs",
          },
        },
      },
    },
    release: {
      consumer: "server",
      resolve: { noExternal: true },
      build: {
        outDir: fromPackage("dist/actions/release"),
        rolldownOptions: {
          preserveEntrySignatures: "strict",
          input: releaseEntries,
          output: {
            entryFileNames: "[name].mjs",
            chunkFileNames: "[name]-[hash].mjs",
          },
        },
      },
    },
    workflow: {
      consumer: "server",
      resolve: { noExternal: true },
      build: {
        outDir: fromPackage("dist/actions/cli"),
        rolldownOptions: {
          input: fromPackage("src/combined-cli.ts"),
          output: {
            entryFileNames: "index.mjs",
            postBanner: "#!/usr/bin/env node",
          },
        },
      },
    },
  },
  builder: {
    sharedConfigBuild: true,
    async buildApp(builder) {
      await builder.build(builder.environments.client);
      await builder.build(builder.environments.release);
      await builder.build(builder.environments.workflow);
    },
  },
});
