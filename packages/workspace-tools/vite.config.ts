import { discoverEntries, packageBin } from "@moyarich/vite-plugin-package-bin";
import { defineConfig } from "vite";
const runtimeEntries = discoverEntries({
  pattern: "src/runtime/*-entry.ts",
  name: "*-entry",
});

export default defineConfig({
  environments: {
    runtime: {
      consumer: "server",
      resolve: { noExternal: true },
      build: {
        target: "node24",
        outDir: "dist/actions",
        emptyOutDir: true,
        minify: false,
        rolldownOptions: {
          preserveEntrySignatures: "strict",
          input: Object.fromEntries(
            Object.entries(runtimeEntries).map(([name, source]) => [
              `${name}/index`,
              source,
            ]),
          ),
          output: {
            entryFileNames: "[name].mjs",
            chunkFileNames: "_chunks/[name]-[hash].mjs",
          },
        },
      },
    },
  },
  plugins: [
    packageBin({
      outDir: "dist/bin",
      emptyOutDir: false,
      builds: [
        {
          input: discoverEntries({
            pattern: "src/**/*-bin.ts",
            name: "*-bin",
          }),
          external: ["oxc-parser", /^@changesets\//],
        },
      ],
    }),
  ],
});
