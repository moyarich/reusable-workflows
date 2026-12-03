import { MDXProvider } from "@mdx-js/react";
import { DynamicIcon } from "lucide-react/dynamic";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  DocumentationLink,
  createContentRouting,
} from "@moyarich/moyaforge/headless";
import { RegistryRoutes } from "@moyarich/moyaforge/registry-routes";
import { DocumentationSite } from "./components/ui/Layout/DocumentationSite/index.js";
import { SidebarV1, Navigation } from "./components/ui/SidebarV1/index.js";
import { buildDocumentationGroups } from "@moyarich/moyaforge-mdx/navigation";
import { searchPages } from "@moyarich/moyaforge-search-sqlite/client";
import { routes } from "virtual:moyaforge-mdx/metadata";
import registry from "../registry.config";
import { Playground } from "./Playground";
import { CodeBlock } from "./components/ui/CodeBlock/index.js";
import { CodeGroup } from "./components/ui/CodeGroup/index.js";
import { CodeTab } from "./components/ui/CodeGroup/CodeTab.js";

const components = {
  Playground,
  Icon: DynamicIcon,
  a: DocumentationLink,
  pre: CodeBlock,
  CodeBlock,
  CodeGroup,
  CodeTab,
};
const groups = buildDocumentationGroups(routes, registry.sources);
const routing = createContentRouting(routes);

async function search(query: string) {
  return routing.searchResultPages(await searchPages(query)).map((page) => ({
    path: page.path,
    label: page.title,
    source: page.source,
    sourcePath: page.sourcePath,
  }));
}

export function App() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  if (pathname === "/") return <Navigate to="/docs" replace />;

  return (
    <MDXProvider components={components}>
      <DocumentationSite
        title="Reusable Workflows & Workspace Tools"
        pages={routes}
        currentPath={pathname}
        onNavigate={navigate}
        onSearch={search}
        sidebar={
          <SidebarV1>
            <Navigation groups={groups} />
          </SidebarV1>
        }
      >
        <RegistryRoutes
          fallback={<p>Loading documentation…</p>}
          notFound={<h1>Page not found</h1>}
          renderPage={(_page, content) => (
            <article className="content-page">{content}</article>
          )}
        />
      </DocumentationSite>
    </MDXProvider>
  );
}
