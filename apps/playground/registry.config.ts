import type { RegistryConfiguration } from "@moyarich/moyaforge-mdx/vite";

export default {
  sources: {
    docs: {
      base: "../../docs",
      include: ["**/*.{md,mdx}"],
      pageFiles: "all",
      navigation: { label: "Documentation", order: 1 },
    },
    examples: {
      base: "../../examples",
      include: ["**/*.{md,mdx}"],
      pageFiles: "all",
      navigation: { label: "Workflow Examples", order: 2 },
    },
    "workspace-tools": {
      base: "../../packages/workspace-tools/docs",
      include: ["**/*.{md,mdx}"],
      pageFiles: "all",
      navigation: { label: "Workspace Tools", order: 3 },
    },
    "workspace-tools-examples": {
      base: "../../packages/workspace-tools/examples",
      include: ["**/*.{md,mdx}"],
      pageFiles: "all",
      navigation: { label: "Workspace Tools Examples", order: 4 },
    },
  },
} satisfies RegistryConfiguration;
