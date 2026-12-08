import { globSync } from "node:fs";
import { basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { discoverEntries, packageBin } from "@moyarich/vite-plugin-package-bin";
import { viteStaticCopy } from "vite-plugin-static-copy";

const fromPackage = (path: string) =>
  fileURLToPath(new URL(path, import.meta.url));
const root = fromPackage("./");
const actionEntries = Object.fromEntries(
  globSync("src/*/action-entry.ts", { cwd: root })
    .sort()
    .map((file) => [`${basename(dirname(file))}/index`, fromPackage(file)]),
);
const releaseEntries = discoverEntries({
  root,
  pattern: "src/release/*-cli.ts",
  name: "*-cli",
});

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
    packageBin({
      outDir: "dist/actions",
      emptyOutDir: true,
      builds: [{ input: { "workflow-actions": "src/combined-cli.ts" } }],
    }),
    viteStaticCopy({
      targets: [
        {
          src: "build-input/schemas/*.json",
          dest: "schemas",
          rename: { stripBase: true },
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
  },
});
