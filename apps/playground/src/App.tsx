import { MDXProvider } from "@mdx-js/react";
import { DynamicIcon } from "lucide-react/dynamic";
import { Link, Navigate, useLocation } from "react-router-dom";
import { DocumentationLink } from "@moyarich/moyaforge/headless";
import { RegistryRoutes } from "@moyarich/moyaforge/registry-routes";
import { navigation } from "virtual:moyaforge-mdx/metadata";
import registry from "../registry.config";
import { Playground } from "./Playground";

const components = { Playground, Icon: DynamicIcon, a: DocumentationLink };

export function App() {
  const { pathname } = useLocation();
  if (pathname === "/") return <Navigate to="/docs" replace />;

  return (
    <div className="app-shell">
      <header className="site-header">
        <div>
          <p className="eyebrow">moyarich/reusable-workflows</p>
          <h1>Reusable Workflows &amp; Workspace Tools</h1>
        </div>
        <a href="https://github.com/moyarich/reusable-workflows">
          GitHub repository
        </a>
      </header>
      <div className="playground-layout">
        <aside className="sidebar" aria-label="Documentation navigation">
          {Object.entries(registry.sources).map(([source, config]) => (
            <section key={source} className="sidebar-section">
              <h2>{config.navigation.label}</h2>
              <nav>
                {navigation
                  .filter((page) => page.source === source)
                  .map((page) => (
                    <Link key={page.path} to={page.path}>
                      {page.title}
                    </Link>
                  ))}
              </nav>
            </section>
          ))}
        </aside>
        <main className="content">
          <MDXProvider components={components}>
            <RegistryRoutes
              fallback={<p>Loading documentation…</p>}
              notFound={<h1>Page not found</h1>}
              renderPage={(_page, content) => (
                <article className="content-page">{content}</article>
              )}
            />
          </MDXProvider>
        </main>
      </div>
    </div>
  );
}
