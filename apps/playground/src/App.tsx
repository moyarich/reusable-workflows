import { MDXProvider } from "@mdx-js/react";
import { DynamicIcon } from "lucide-react/dynamic";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  DocumentationLink,
  createContentRouting,
} from "@moyarich/moyaforge/headless";
import { RegistryRoutes } from "@moyarich/moyaforge/registry-routes";
import { DocumentationSite } from "@moyarich/moyaforge-ui/components/Layout/DocumentationSite";
import {
  SidebarV1,
  Navigation,
} from "@moyarich/moyaforge-ui/components/SidebarV1";
import { buildDocumentationGroups } from "@moyarich/moyaforge-mdx/navigation";
import { searchPages } from "@moyarich/moyaforge-search-sqlite/client";
import { routes } from "virtual:moyaforge-mdx/metadata";
import registry from "../registry.config";
import { Playground } from "./Playground";
import "@moyarich/moyaforge-ui/styles.css";

const components = { Playground, Icon: DynamicIcon, a: DocumentationLink };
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
