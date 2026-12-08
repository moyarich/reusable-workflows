import { discoverEntries, packageBin } from "@moyarich/vite-plugin-package-bin";
import { defineConfig } from "vite";
import manifest from "./package.json" with { type: "json" };

const planner = "workspace-prepare-release";
const entries = discoverEntries({
  pattern: "src/**/*-cli.ts",
  name: "*-cli",
});
const commands = Object.entries(entries).filter(([name]) =>
  Object.hasOwn(manifest.bin, name),
);

export default defineConfig({
  plugins: [
    packageBin({
      outDir: "dist/bin",
      emptyOutDir: false,
      builds: [
        {
          input: Object.fromEntries(
            commands.filter(([name]) => name !== planner),
          ),
          external: ["oxc-parser"],
        },
        {
          input: Object.fromEntries(
            commands.filter(([name]) => name === planner),
          ),
          external: [/^@changesets\//, "oxc-parser"],
        },
      ],
    }),
  ],
});
