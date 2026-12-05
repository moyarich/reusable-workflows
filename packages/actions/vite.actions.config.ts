import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { githubActions } from "@moyarich/vite-github-actions";

// Build only package-owned action artifacts.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  plugins: [
    githubActions({
      root: ".",
      build: {
        input: [
          {
            from: "src/*/action-entry.ts",
            to: "dist/actions/{parent}/index.mjs",
          },
        ],
      },
      copy: [
        {
          from: "build-input/schemas/check-dist-config.schema.json",
          to: "dist/actions/check-dist/check-dist-config.schema.json",
        },
        {
          from: "build-input/schemas/copy-config.schema.json",
          to: "dist/actions/copy-files-to-another-repository/config.schema.json",
        },
        {
          from: "build-input/schemas/check-dist-config.schema.json",
          to: "dist/actions/schemas/check-dist-config.schema.json",
        },
        {
          from: "build-input/schemas/copy-config.schema.json",
          to: "dist/actions/schemas/copy-config.schema.json",
        },
      ],
    }),
  ],
});
