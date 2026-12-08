import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { discoverEntries, packageBin } from "@moyarich/vite-plugin-package-bin";
import { viteStaticCopy } from "vite-plugin-static-copy";

const fromPackage = (path: string) =>
  fileURLToPath(new URL(path, import.meta.url));
const root = fromPackage("./");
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
          src: "actions/**/*",
          dest: ".",
          rename: { stripBase: 1 },
        },
      ],
    }),
  ],
  environments: {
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
