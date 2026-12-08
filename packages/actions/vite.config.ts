import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";

const packageEntry = (name: string) =>
  fileURLToPath(import.meta.resolve("@moyarich/workspace-tools/" + name));

const runtimeCommands = [
  "browser-extension-publish",
  "check-dist",
  "copy-files-to-another-repository",
  "release-draft-sync",
  "resolve-workspaces",
  "setup-workspace-tools",
  "validate-release-identity",
  "verify-workflow-runs",
  "workflow-dispatch",
];

const commands = [
  "release/bulk-publish-plan",
  "release/check-npm-publication",
  "release/draft-release-version",
  "release/extension-registry-policy",
  "release/finalize-staged-releases",
  "release/find-canonical-release",
  "release/publication-content",
  "release/publication-guards",
  "release/recover-vsix",
  "release/registry-policy",
  "release/release-artifact",
  "release/release-drafter-config",
  "release/release-package-selection",
  "release/release-record",
  "release/release-target",
];

export default defineConfig({
  build: {
    target: "node24",
    minify: false,
    copyPublicDir: false,
    outDir: "dist/actions",
    emptyOutDir: true,
  },
  plugins: [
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
    client: {
      consumer: "server",
      resolve: { noExternal: true },
      build: {
        rolldownOptions: {
          preserveEntrySignatures: "strict",
          input: {
            "cli/index": packageEntry("cli"),
            ...Object.fromEntries(
              runtimeCommands.map((name) => [
                `${name}/index`,
                packageEntry(`commands/${name}`),
              ]),
            ),
            ...Object.fromEntries(
              commands.map((name) => [name, packageEntry(name)]),
            ),
          },
          output: {
            entryFileNames: "[name].mjs",
            chunkFileNames: "release/_chunks/[name]-[hash].mjs",
          },
        },
      },
    },
  },
});
