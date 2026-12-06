import mdx from "@mdx-js/rollup";
import react from "@vitejs/plugin-react";
import {
  createContentDiscovery,
  createMdxOptions,
  remarkRewriteSourceLinks,
} from "@moyarich/moyaforge-mdx";
import { sqliteSearchPlugin } from "@moyarich/moyaforge-search-sqlite/vite";
import { mdxRegistryPlugin } from "@moyarich/moyaforge-mdx/vite";
import { defineConfig, searchForWorkspaceRoot } from "vite";
import registry from "./registry.config.ts";

const root = import.meta.dirname;
const discovery = createContentDiscovery(registry, root);
const { registry: discovered } = await discovery.get();
const compiler = mdx(
  createMdxOptions({
    additionalRemarkPlugins: [
      [
        remarkRewriteSourceLinks,
        {
          config: registry,
          root,
          routes: discovered.routes,
        },
      ],
    ],
  }),
);

export default defineConfig({
  base: process.env.VITE_BASE_PATH || process.env.PAGES_BASE_PATH || "/",
  plugins: [
    mdxRegistryPlugin({ discovery, registry, root }),
    sqliteSearchPlugin({ discovery, registry, root }),
    {
      ...compiler,
      enforce: "pre",
      transform(code, id) {
        if (id.split("?")[1]?.split("&").includes("raw")) return;
        return compiler.transform.call(this, code, id);
      },
    },
    react({ include: /\.(?:js|jsx|md|mdx|ts|tsx)$/ }),
  ],
  server: { fs: { allow: [searchForWorkspaceRoot(root)] } },
  resolve: { dedupe: ["react", "react-dom", "@mdx-js/react"] },
});
